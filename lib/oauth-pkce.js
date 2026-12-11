// OAuth 2.0 authorization code with PKCE, for one connection.
// The state is random, single use and tied to this browser id. The redirect URI must match
// exactly what was stored. Scopes are the connection's own short list. No personal access tokens.
import { createHash, randomBytes } from 'node:crypto';
import { putTemp, takeTemp } from './db.js';
import { SsrfError, assertApprovedUrl, safeFetch } from './ssrf.js';

export const OAUTH_STATE_TTL = 600;
export const OAUTH_REDIRECT_PATH = '/api/connections/callback';

const b64 = (buffer) => Buffer.from(buffer).toString('base64url');
export const codeVerifier = () => b64(randomBytes(48));
export const codeChallenge = (verifier) => b64(createHash('sha256').update(String(verifier || '')).digest());
export const oauthState = () => b64(randomBytes(32));
export const stateKey = (state) => `oauth:state:${state}`;
const clip = (value, limit) => { const text = String(value ?? ''); return text.length > limit ? `${text.slice(0, limit - 1)}…` : text; };

export function callbackUri(origin) {
  try {
    const url = new URL(OAUTH_REDIRECT_PATH, String(origin || ''));
    if (url.protocol === 'https:') return url.href;
    if (url.protocol === 'http:' && /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) return url.href;
    return '';
  } catch { return ''; }
}

// Builds the sign-in link and stores its one-time state on the server. The browser gets the URL only.
export async function startAuthorization({ connection, userId, redirectUri, now = Date.now() } = {}) {
  if (!connection || connection.auth !== 'oauth') {
    return { ok: false, status: 400, error: 'This connection does not use a sign-in.' };
  }
  for (const field of ['clientId', 'authorizationEndpoint', 'tokenEndpoint']) {
    if (!connection[field]) return { ok: false, status: 400, error: 'This connection is missing its sign-in settings. Ask the owner to fix it.' };
  }
  let endpoint;
  try { endpoint = assertApprovedUrl(connection.authorizationEndpoint); }
  catch (error) { return { ok: false, status: 400, error: error instanceof SsrfError ? error.message : 'The sign-in address is not valid.' }; }

  const redirect = String(redirectUri || '').trim();
  let parsed;
  try { parsed = new URL(redirect); } catch { return { ok: false, status: 400, error: 'The sign-in return address is not valid.' }; }
  if (!/^https?:$/.test(parsed.protocol)) return { ok: false, status: 400, error: 'The sign-in return address must use http or https.' };

  const verifier = codeVerifier();
  const state = oauthState();
  const stored = await putTemp(stateKey(state), {
    connectionId: String(connection.id || ''),
    userId: String(userId || ''),
    redirectUri: redirect,
    verifier,
    createdAt: now,
  }, OAUTH_STATE_TTL);
  if (!stored) return { ok: false, status: 503, error: 'The sign-in could not be started. Try again.' };

  const url = new URL(endpoint.href);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', connection.clientId);
  url.searchParams.set('redirect_uri', redirect);
  const scope = (Array.isArray(connection.scopes) ? connection.scopes : []).join(' ');
  if (scope) url.searchParams.set('scope', scope);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge(verifier));
  url.searchParams.set('code_challenge_method', 'S256');
  if (url.href.length > 2000) return { ok: false, status: 400, error: 'The sign-in address is too long.' };
  return { ok: true, url: url.href, state, redirectUri: redirect };
}

// Consumes the state once, then checks the session, the age and the exact redirect URI.
export async function finishAuthorization({ state, userId, redirectUri, code, now = Date.now() } = {}) {
  const value = String(state || '');
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(value)) return { ok: false, status: 400, reason: 'state', error: 'The sign-in state is not valid. Start again.' };
  const pending = await takeTemp(stateKey(value));
  if (!pending) return { ok: false, status: 400, reason: 'state', error: 'This sign-in link is used or no longer valid. Start again.' };
  if (now - Number(pending.createdAt || 0) > OAUTH_STATE_TTL * 1000) {
    return { ok: false, status: 400, reason: 'expired', error: 'This sign-in link expired. Start again.' };
  }
  if (!userId || String(pending.userId) !== String(userId)) {
    return { ok: false, status: 403, reason: 'session', error: 'This sign-in belongs to another browser. Start again in this browser.' };
  }
  if (String(pending.redirectUri) !== String(redirectUri || '')) {
    return { ok: false, status: 400, reason: 'redirect', error: 'The sign-in return address does not match. Start again.' };
  }
  if (!code) return { ok: false, status: 400, reason: 'code', error: 'The server did not return a sign-in code. Start again.' };
  return { ok: true, pending };
}

// The default transport for token and revoke requests: the same SSRF guard as every other server
// call, so the address is checked, pinned and bounded. No discovery request is made: the token and
// revocation URLs are owner-approved at save time and checked again here on every call.
async function guardedPost(url, { body, headers = {}, timeoutMs = 8000, lookup }) {
  const response = await safeFetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    body,
    timeoutMs,
    maxBytes: 65536,
    lookup,
  });
  return { ok: response.ok, status: response.status, text: response.text };
}

// Exchanges the code. The client secret is read from the server environment; it is never stored
// in the connection record and never returned. Error text never includes the provider body.
export async function exchangeCode({
  connection,
  code,
  verifier,
  redirectUri,
  fetchImpl,
  lookup,
  timeoutMs = 8000,
  secret = process.env[String(connection?.clientSecretEnv || '') || '__none__'],
} = {}) {
  if (!connection?.tokenEndpoint) return { ok: false, reason: 'endpoint', error: 'This connection has no token endpoint.' };
  if (!connection.clientSecretEnv || !secret) {
    return { ok: false, reason: 'client', error: `The server has no client secret for this connection. Set ${connection.clientSecretEnv || 'its client secret setting'}.` };
  }
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: String(code || ''),
    redirect_uri: String(redirectUri || ''),
    client_id: String(connection.clientId || ''),
    client_secret: String(secret),
    code_verifier: String(verifier || ''),
  }).toString();
  let response;
  try {
    response = fetchImpl
      ? await fetchImpl(connection.tokenEndpoint, { method: 'POST', body, headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' } })
      : await guardedPost(connection.tokenEndpoint, { body, lookup });
  } catch {
    return { ok: false, reason: 'network', error: 'The sign-in server could not be reached. Try again.' };
  }
  if (!response?.ok) {
    return { ok: false, reason: 'refused', error: `The sign-in server refused the code${response?.status ? ` (HTTP ${response.status})` : ''}. Start again.` };
  }
  let payload;
  try { payload = JSON.parse(String(response.text || '')); }
  catch { return { ok: false, reason: 'response', error: 'The sign-in server sent an unreadable answer. Try again.' }; }
  if (payload?.error) return { ok: false, reason: 'refused', error: 'The sign-in server refused the code. Start again.' };
  const accessToken = String(payload?.access_token || '');
  if (accessToken.length < 8 || accessToken.length > 8192) return { ok: false, reason: 'token', error: 'The sign-in server did not return a usable token.' };
  if (payload?.token_type && !/^bearer$/i.test(String(payload.token_type))) return { ok: false, reason: 'token', error: 'The sign-in server returned an unsupported token type.' };
  const expiresIn = Number(payload?.expires_in);
  const scopes = String(payload?.scope || '').split(/\s+/).filter(Boolean).slice(0, 20);
  return {
    ok: true,
    accessToken,
    refreshToken: typeof payload?.refresh_token === 'string' ? payload.refresh_token : '',
    expiresAt: Number.isFinite(expiresIn) && expiresIn > 0 ? Date.now() + Math.min(expiresIn, 90 * 24 * 60 * 60) * 1000 : 0,
    scopes,
  };
}

// Asks the provider to cancel the token. When no revocation endpoint is set, the caller deletes it.
export async function revokeToken({ connection, token, fetchImpl, lookup, timeoutMs = 6000 } = {}) {
  if (!connection?.revocationEndpoint || !token) return { ok: false, reason: 'none' };
  const body = new URLSearchParams({ token: String(token), token_type_hint: 'access_token' }).toString();
  try {
    const response = fetchImpl
      ? await fetchImpl(connection.revocationEndpoint, { method: 'POST', body })
      : await guardedPost(connection.revocationEndpoint, { body, timeoutMs, lookup });
    return { ok: Boolean(response?.ok), reason: response?.ok ? '' : 'refused' };
  } catch { return { ok: false, reason: 'network' }; }
}

export const describeOauthError = (error) => clip(error, 160);
