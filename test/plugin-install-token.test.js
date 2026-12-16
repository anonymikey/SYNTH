// A plugin install uses the connected GitHub App account for the GitHub file list.
// This test covers the chain: a session cookie gives the GitHub App user token, the marketplace
// reader sends that token to GitHub, and the API route wires the two together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

test('a plugin install passes the connected GitHub App token to the marketplace reader', async (t) => {
  const env = {
    GITHUB_APP_CLIENT_ID: 'Iv1.testclientid',
    GITHUB_APP_CLIENT_SECRET: 'test-client-secret',
    GITHUB_APP_SLUG: 'synth-test-app',
    GITHUB_CALLBACK_URL: 'https://synth.example/api/integrations/github/callback',
    GITHUB_SETUP_URL: 'https://synth.example/api/integrations/github/installed',
    GITHUB_SESSION_SECRET: 'b'.repeat(64),
    GITHUB_TOKEN: 'ghp_0123456789abcdefghij',
    UPSTASH_REDIS_REST_URL: 'https://upstash.example.test',
    UPSTASH_REDIS_REST_TOKEN: 'test-upstash-token',
  };
  const saved = {};
  for (const key of Object.keys(env)) {
    saved[key] = process.env[key];
    process.env[key] = env[key];
  }
  const priorFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = priorFetch;
    for (const key of Object.keys(env)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  // Shared storage in memory, so the GitHub session can be loaded as connected.
  const kv = new Map();
  let treeCall = null;
  const tree = [
    { path: 'plugins/demo/.claude-plugin/plugin.json', type: 'blob' },
    { path: 'plugins/demo/skills/one/SKILL.md', type: 'blob' },
  ];
  const fakeFetch = async (url, options = {}) => {
    const target = String(url);
    if (target === env.UPSTASH_REDIS_REST_URL) {
      const [op, key, value] = JSON.parse(options.body);
      if (op === 'GET') return Response.json({ result: kv.get(key) ?? null });
      if (op === 'SET') { kv.set(key, value); return Response.json({ result: 'OK' }); }
      if (op === 'DEL') { kv.delete(key); return Response.json({ result: 1 }); }
      return Response.json({ error: `unexpected Redis command ${op}` });
    }
    if (target === 'https://raw.githubusercontent.com/anthropics/claude-plugins-official/main/.claude-plugin/marketplace.json') {
      return {
        ok: true,
        status: 200,
        text: JSON.stringify({
          plugins: [{
            name: 'demo',
            displayName: 'Demo',
            description: 'A demo plugin',
            author: { name: 'Acme' },
            source: { source: 'git-subdir', url: 'https://github.com/acme/plugins.git', path: 'plugins/demo', sha: 'abc123' },
          }],
        }),
      };
    }
    if (target.includes('/git/trees/')) {
      treeCall = { url: target, headers: options.headers || {} };
      return { ok: true, status: 200, text: JSON.stringify({ tree }) };
    }
    if (target.endsWith('/plugin.json')) return { ok: true, status: 200, text: JSON.stringify({ name: 'demo', version: '1.0.0', description: 'A demo plugin' }), bytes: 60 };
    if (target.endsWith('/SKILL.md')) return { ok: true, status: 200, text: `---\nname: one\ndescription: ${'Use this skill when the demo needs one clear answer. '.repeat(6)}\n---\n\nDo it.`, bytes: 120 };
    return { ok: false, status: 404, text: '' };
  };
  globalThis.fetch = fakeFetch;

  // Import after the environment is set, so storage is shared and the GitHub App is configured.
  const github = await import('../lib/github-app.js');
  const marketplace = await import('../lib/plugin-marketplace.js');

  const sessionId = randomBytes(32).toString('base64url');
  const accessToken = 'ghu_connectedAppToken0123456789abcd';
  const now = Date.now();
  await github.saveGitHubSession(sessionId, {
    accessToken,
    refreshToken: 'ghr_refreshToken0123456789abcdef',
    accessExpiresAt: now + 60 * 60 * 1000,
    refreshExpiresAt: now + 24 * 60 * 60 * 1000,
    user: { id: 7, login: 'octocat' },
  });
  const request = { headers: new Headers({ cookie: `synth_github_session=${sessionId}` }) };
  const token = await github.githubAccessTokenFor(request);
  assert.equal(token, accessToken, 'the connected GitHub App session must give its user token');
  assert.equal(await github.githubAccessTokenFor({ headers: new Headers() }), '');

  const input = await marketplace.marketplaceInstallInput('demo', { token, fetch: fakeFetch, now });
  assert.equal(input.ok, true, input.error);
  assert.ok(treeCall, 'the plugin install must read the GitHub file list');
  assert.equal(treeCall.headers.authorization, `Bearer ${accessToken}`, 'the connected token must reach GitHub, not GITHUB_TOKEN');
  assert.equal(input.components.skills.length, 1);

  // The API route must pass the connected token into the marketplace reader on install.
  const route = readFileSync(new URL('../app/api/plugins/route.js', import.meta.url), 'utf8');
  assert.match(route, /import \{ githubAccessTokenFor \} from '\.\.\/\.\.\/\.\.\/lib\/github-app'/);
  assert.match(route, /marketplaceInstallInput\(catalogName,\s*\{\s*token:\s*await githubAccessTokenFor\(request\)\s*\}/);
});
