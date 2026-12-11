import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const ENV_NAMES = ['ADMIN_PASSWORD', 'SYNTH_WORKSPACE_ID', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'];
const saved = Object.fromEntries(ENV_NAMES.map((k) => [k, process.env[k]]));

function setEnv(values) {
  for (const name of ENV_NAMES) {
    if (values[name] === undefined) delete process.env[name];
    else process.env[name] = values[name];
  }
}

function restoreEnv() {
  for (const name of ENV_NAMES) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
}

beforeEach(() => {
  setEnv({ ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: 'test-workspace', UPSTASH_REDIS_REST_URL: undefined, UPSTASH_REDIS_REST_TOKEN: undefined });
});
afterEach(() => {
  restoreEnv();
});

const { POST: skillsPost, GET: skillsGet } = await import('../app/api/skills/route.js');
const { POST: designsPost, GET: designsGet } = await import('../app/api/design-systems/route.js');
const { POST: connectionsPost, GET: connectionsGet } = await import('../app/api/connections/route.js');
const { GET: modelsGet } = await import('../app/api/models/route.js');

const ownerCookie = 'synthai_admin=' + crypto.createHmac('sha256', 'temp-owner-pass').update('synthai-admin').digest('hex');

function req(path, method, body, cookie) {
  const headers = { 'content-type': 'application/json', host: 'synth.test', origin: 'https://synth.test' };
  if (cookie) headers.cookie = cookie;
  return new Request(`https://synth.test${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const skillBody = { scope: 'workspace', skill: { name: 'x-test', description: 'desc long enough', instructions: 'do it', scope: 'workspace' } };
const designBody = { system: { name: 'x-design', colors: { light: { background: '#ffffff' }, dark: { background: '#101724' } }, scope: 'workspace' } };
const connBody = { action: 'save', connection: { name: 'x-conn', url: 'https://mcp.example.com/mcp', auth: 'none', access: 'read', allowedTools: ['a.b'] } };

test('ownerConfigured: missing ADMIN_PASSWORD → false', async () => {
  const { ownerConfigured } = await import('../lib/auth.js');
  setEnv({ ADMIN_PASSWORD: undefined, SYNTH_WORKSPACE_ID: 'test-workspace' });
  assert.equal(ownerConfigured(), false);
});

test('ownerConfigured: missing SYNTH_WORKSPACE_ID → false', async () => {
  const { ownerConfigured } = await import('../lib/auth.js');
  setEnv({ ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: undefined });
  assert.equal(ownerConfigured(), false);
});

test('ownerConfigured: both present → true', async () => {
  const { ownerConfigured } = await import('../lib/auth.js');
  setEnv({ ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: 'test-workspace' });
  assert.equal(ownerConfigured(), true);
});

test('workspaceConfigured: missing → false', async () => {
  const { workspaceConfigured } = await import('../lib/skills-identity.js');
  setEnv({ SYNTH_WORKSPACE_ID: undefined });
  assert.equal(workspaceConfigured(), false);
  setEnv({ SYNTH_WORKSPACE_ID: 'test-workspace' });
  assert.equal(workspaceConfigured(), true);
});

test('skills: missing ADMIN_PASSWORD refuses workspace write', async () => {
  setEnv({ ADMIN_PASSWORD: undefined, SYNTH_WORKSPACE_ID: 'test-workspace' });
  const r = await skillsPost(req('/api/skills', 'POST', skillBody));
  assert.equal(r.status, 403);
});

test('skills: missing SYNTH_WORKSPACE_ID refuses workspace write', async () => {
  setEnv({ ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: undefined });
  const r = await skillsPost(req('/api/skills', 'POST', skillBody));
  assert.equal(r.status, 403);
});

test('skills: both missing refuses workspace write', async () => {
  setEnv({ ADMIN_PASSWORD: undefined, SYNTH_WORKSPACE_ID: undefined });
  const r = await skillsPost(req('/api/skills', 'POST', skillBody));
  assert.equal(r.status, 403);
});

test('skills: wrong cookie refuses workspace write', async () => {
  const r = await skillsPost(req('/api/skills', 'POST', skillBody, 'synthai_admin=deadbeef'));
  assert.equal(r.status, 403);
});

test('skills: missing SYNTH_WORKSPACE_ID returns empty workspace list', async () => {
  setEnv({ ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: undefined });
  const r = await skillsGet(req('/api/skills', 'GET'));
  const data = await r.json();
  assert.equal(r.status, 200);
  assert.deepEqual(data.workspace, []);
  assert.equal(data.ownerConfigured, false);
});

test('skills: a workspace request is never downgraded to personal', async () => {
  const r = await skillsPost(req('/api/skills', 'POST', { skill: { name: 'x-test', description: 'desc long enough', instructions: 'do it', scope: 'workspace' } }, 'synthai_admin=deadbeef'));
  assert.equal(r.status, 403);
});

test('design-systems: missing vars refuse workspace write', async () => {
  for (const combo of [
    { ADMIN_PASSWORD: undefined, SYNTH_WORKSPACE_ID: 'test-workspace' },
    { ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: undefined },
    { ADMIN_PASSWORD: undefined, SYNTH_WORKSPACE_ID: undefined },
  ]) {
    setEnv(combo);
    const r = await designsPost(req('/api/design-systems', 'POST', designBody));
    assert.equal(r.status, 403, JSON.stringify(combo));
  }
  setEnv({ ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: 'test-workspace' });
  const r2 = await designsPost(req('/api/design-systems', 'POST', designBody, 'synthai_admin=deadbeef'));
  assert.equal(r2.status, 403);
});

test('design-systems: missing SYNTH_WORKSPACE_ID returns empty workspace list', async () => {
  setEnv({ ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: undefined });
  const r = await designsGet(req('/api/design-systems', 'GET'));
  const data = await r.json();
  assert.equal(r.status, 200);
  assert.deepEqual(data.workspace, []);
});

test('connections: missing vars refuse registry writes', async () => {
  for (const combo of [
    { ADMIN_PASSWORD: undefined, SYNTH_WORKSPACE_ID: 'test-workspace' },
    { ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: undefined },
    { ADMIN_PASSWORD: undefined, SYNTH_WORKSPACE_ID: undefined },
  ]) {
    setEnv(combo);
    const r = await connectionsPost(req('/api/connections', 'POST', connBody));
    assert.equal(r.status, 403, JSON.stringify(combo));
  }
  setEnv({ ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: 'test-workspace' });
  const r2 = await connectionsPost(req('/api/connections', 'POST', connBody, 'synthai_admin=deadbeef'));
  assert.equal(r2.status, 403);
});

test('connections: missing SYNTH_WORKSPACE_ID returns empty connections', async () => {
  setEnv({ ADMIN_PASSWORD: 'temp-owner-pass', SYNTH_WORKSPACE_ID: undefined });
  const r = await connectionsGet(req('/api/connections', 'GET'));
  const data = await r.json();
  assert.equal(r.status, 200);
  assert.deepEqual(data.connections, []);
});

test('admin routes return 401 without a valid owner cookie', async () => {
  const r = await modelsGet(req('/api/models', 'GET'));
  assert.equal(r.status, 401);
});
