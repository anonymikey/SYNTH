import test from 'node:test';
import assert from 'node:assert/strict';
import { codeChallenge, codeVerifier, exchangeCode, finishAuthorization, oauthState, revokeToken, startAuthorization } from '../lib/oauth-pkce.js';

const connection = (overrides = {}) => ({
  id: 'cn_oauth1',
  name: 'notes',
  url: 'https://mcp.example.com/mcp',
  auth: 'oauth',
  clientId: 'client-123456',
  clientSecretEnv: 'SYNTH_TEST_CLIENT_SECRET',
  authorizationEndpoint: 'https://auth.example.com/authorize',
  tokenEndpoint: 'https://auth.example.com/token',
  scopes: ['notes.read'],
  allowedTools: ['notes.list'],
  access: 'read',
  enabled: true,
  killed: false,
  version: 1,
  ...overrides,
});

const me = (label) => `oauth_${label}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

test('PKCE uses S256 and a verifier within the RFC length', () => {
  const verifier = codeVerifier();
  assert.match(verifier, /^[A-Za-z0-9_-]{43,128}$/);
  assert.match(codeChallenge(verifier), /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(codeChallenge(verifier), codeChallenge(codeVerifier()));
  assert.notEqual(oauthState(), oauthState());
});

test('the sign-in link carries PKCE and state but never a client secret', async () => {
  const user = me('start');
  const redirectUri = 'https://synth.example.com/api/connections/callback';
  const started = await startAuthorization({ connection: connection(), userId: user, redirectUri });
  assert.equal(started.ok, true);
  const url = new URL(started.url);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('redirect_uri'), redirectUri);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('scope'), 'notes.read');
  assert.match(url.searchParams.get('state'), /^[A-Za-z0-9_-]{20,128}$/);
  assert.equal(url.searchParams.has('client_secret'), false);
  assert.equal(started.url.includes('not-a-secret'), false);
});

test('the state is single use, tied to this browser and to the exact return address', async () => {
  const started = await startAuthorization({ connection: connection(), userId: me('one'), redirectUri: 'https://synth.example.com/api/connections/callback' });
  const user = me('one');
  const second = await startAuthorization({ connection: connection(), userId: user, redirectUri: 'https://synth.example.com/api/connections/callback' });
  const wrong = await finishAuthorization({ state: second.state, userId: me('other'), redirectUri: 'https://synth.example.com/api/connections/callback', code: 'abc' });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.reason, 'session');

  const reused = await finishAuthorization({ state: second.state, userId: user, redirectUri: 'https://synth.example.com/api/connections/callback', code: 'abc' });
  assert.equal(reused.ok, false);
  assert.equal(reused.reason, 'state');

  const fresh = await startAuthorization({ connection: connection(), userId: user, redirectUri: 'https://synth.example.com/api/connections/callback' });
  const mismatch = await finishAuthorization({ state: fresh.state, userId: user, redirectUri: 'https://synth.example.com/api/connections/other', code: 'abc' });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.reason, 'redirect');
  assert.equal(started.ok, true);
});

test('an expired state is refused', async () => {
  const user = me('expired');
  const started = await startAuthorization({ connection: connection(), userId: user, redirectUri: 'https://synth.example.com/api/connections/callback', now: Date.now() - 11 * 60 * 1000 });
  const finished = await finishAuthorization({ state: started.state, userId: user, redirectUri: 'https://synth.example.com/api/connections/callback', code: 'abc' });
  assert.equal(finished.ok, false);
  assert.equal(finished.reason, 'expired');
});

test('a bad state value is refused without any storage read', async () => {
  const finished = await finishAuthorization({ state: '../../etc', userId: 'x', redirectUri: 'https://synth.example.com/cb', code: 'abc' });
  assert.equal(finished.ok, false);
  assert.equal(finished.reason, 'state');
});

test('the token request sends the verifier and the exact return address', async () => {
  process.env.SYNTH_TEST_CLIENT_SECRET = 'server-secret-value';
  let seen = null;
  const fetchImpl = async (url, options) => {
    seen = { url, body: String(options.body) };
    return { ok: true, status: 200, text: JSON.stringify({ access_token: 'access-token-value-123', token_type: 'Bearer', expires_in: 3600, scope: 'notes.read' }) };
  };
  const result = await exchangeCode({ connection: connection(), code: 'the-code', verifier: 'the-verifier', redirectUri: 'https://synth.example.com/api/connections/callback', fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.accessToken, 'access-token-value-123');
  const form = new URLSearchParams(seen.body);
  assert.equal(form.get('grant_type'), 'authorization_code');
  assert.equal(form.get('code'), 'the-code');
  assert.equal(form.get('code_verifier'), 'the-verifier');
  assert.equal(form.get('redirect_uri'), 'https://synth.example.com/api/connections/callback');
  assert.equal(form.get('client_id'), 'client-123456');
  assert.equal(seen.url, 'https://auth.example.com/token');
  assert.ok(result.expiresAt > Date.now());
});

test('a refused code gives a short error and no token', async () => {
  process.env.SYNTH_TEST_CLIENT_SECRET = 'server-secret-value';
  const fetchImpl = async () => ({ ok: false, status: 400, text: JSON.stringify({ error: 'invalid_grant', access_token: 'leaked-token' }) });
  const result = await exchangeCode({ connection: connection(), code: 'bad', verifier: 'v', redirectUri: 'https://synth.example.com/cb', fetchImpl });
  assert.equal(result.ok, false);
  assert.match(result.error, /HTTP 400/);
  assert.equal(JSON.stringify(result).includes('leaked-token'), false);
});

test('a connection without a server secret cannot exchange a code', async () => {
  const result = await exchangeCode({ connection: connection({ clientSecretEnv: 'SYNTH_MISSING_SECRET' }), code: 'c', verifier: 'v', redirectUri: 'https://synth.example.com/cb', fetchImpl: async () => ({ ok: true, status: 200, text: '{}' }) });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'client');
});

test('the token and revoke requests use the same SSRF guard as every other server call', async () => {
  process.env.SYNTH_TEST_CLIENT_SECRET = 'server-secret-value';
  let sent = 0;
  const lookup = async () => { sent += 1; return [{ address: '10.0.0.5', family: 4 }]; };
  const exchanged = await exchangeCode({ connection: connection(), code: 'the-code', verifier: 'v', redirectUri: 'https://synth.example.com/cb', lookup });
  assert.equal(exchanged.ok, false);
  assert.equal(exchanged.reason, 'network');
  assert.equal(exchanged.error.includes('server-secret-value'), false);
  const revoked = await revokeToken({ connection: connection({ revocationEndpoint: 'https://auth.example.com/revoke' }), token: 'a-token-value-123456', lookup });
  assert.equal(revoked.ok, false);
  assert.equal(revoked.reason, 'network');
  assert.equal(sent, 2, 'each request resolved once, and both were refused');
});

test('a sign-in endpoint that is not https is refused at the start', async () => {
  const started = await startAuthorization({
    connection: connection({ authorizationEndpoint: 'http://auth.example.com/authorize' }),
    userId: me('http'),
    redirectUri: 'https://synth.example.com/api/connections/callback',
  });
  assert.equal(started.ok, false);
  assert.match(started.error, /https/);
});
