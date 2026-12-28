#!/usr/bin/env node
// Smoke test for a deployed SYNTH preview. It checks the skills, design-system and
// connection APIs, the owner gate, the cross-site gate and the URL guard.
// It never calls a model and it never writes a secret to disk or to a log.
//
// Usage: node test/preview-smoke.mjs <preview-url> [owner-password]
// Exit code 0 means every check passed. Exit code 1 means one check failed.
// Exit code 2 means the arguments are wrong.

const [rawBase, password = ''] = process.argv.slice(2);
if (!rawBase) {
  console.error('Usage: node test/preview-smoke.mjs <preview-url> [owner-password]');
  process.exit(2);
}

let root;
try {
  const url = new URL(rawBase);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('scheme');
  root = url.origin;
} catch {
  console.error(`That preview URL is not valid: ${rawBase}`);
  process.exit(2);
}

const TIMEOUT_MS = 20000;
const STAMP = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const results = [];
const madeSkills = [];
const madeDesigns = [];
const madeConnections = [];

// A cookie jar per browser. The server ties personal data to the synth_skills_user cookie.
class Jar {
  constructor(label) {
    this.label = label;
    this.cookies = new Map();
  }

  header() {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  take(response) {
    const lines = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie')].filter(Boolean);
    for (const line of lines) {
      const pair = String(line).split(';')[0];
      const index = pair.indexOf('=');
      if (index < 1) continue;
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      if (/max-age=0/i.test(line) || !value) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  has(name) {
    return this.cookies.has(name);
  }
}

async function request(jar, path, { method = 'GET', body, origin } = {}) {
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (origin) headers.origin = origin;
  const cookie = jar.header();
  if (cookie) headers.cookie = cookie;
  let response;
  try {
    response = await fetch(`${root}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    jar.take({ headers: { get: () => null } });
    return { status: 0, text: '', json: null, error: error?.message || String(error) };
  }
  const text = await response.text().catch(() => '');
  jar.take(response);
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, text, json };
}

function short(value, max = 120) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function serverReason(result) {
  if (result.error) return result.error;
  const message = result.json?.error || result.json?.message || result.text;
  return message ? `HTTP ${result.status}: ${short(message)}` : `HTTP ${result.status}`;
}

async function check(name, task) {
  let outcome;
  try {
    outcome = await task();
  } catch (error) {
    outcome = { ok: false, reason: short(error?.message || error, 160) };
  }
  results.push({ name, ok: outcome.ok === true });
  console.log(`${outcome.ok ? 'PASS' : 'FAIL'}  ${name}  ${short(outcome.reason || '', 160)}`);
}

const ok = (reason) => ({ ok: true, reason });
const fail = (reason) => ({ ok: false, reason });

const skillDraft = (overrides = {}) => ({
  name: `smoke-skill-${STAMP}`,
  description: 'A preview smoke test skill.',
  instructions: 'Reply with the word smoke.',
  scope: 'personal',
  enabled: true,
  ...overrides,
});

const connectionDraft = (name, url) => ({
  name,
  url,
  auth: 'none',
  access: 'read',
  scopes: [],
  allowedTools: [],
});

const designWithColour = (colour) => ({
  name: `smoke-design-${STAMP}`,
  description: 'A preview smoke test design system.',
  colors: {
    light: { background: colour },
    dark: { background: '#101724' },
  },
});

const userJar = new Jar('visitor');
const otherJar = new Jar('other visitor');
const ownerJar = new Jar('owner');
let ownerReady = false;

async function loginOwner() {
  if (!password) return fail('no owner password was given');
  if (ownerReady) return ok('owner session already open');
  const result = await request(ownerJar, '/api/admin/login', { method: 'POST', body: { password } });
  if (result.status !== 200) return fail(`the login was refused: ${serverReason(result)}`);
  if (!ownerJar.has('synthai_admin')) return fail('the login answered 200 but set no owner cookie');
  ownerReady = true;
  return ok('owner session open');
}

// 1. Skills read and persistent storage.
await check('GET /api/skills returns 200 and persistent: true', async () => {
  const result = await request(userJar, '/api/skills');
  if (result.status !== 200) return fail(serverReason(result));
  if (result.json?.persistent !== true) return fail(`persistent is ${JSON.stringify(result.json?.persistent)}; Upstash is not used`);
  return ok('200, persistent');
});

// 2. Connections read and the token-key warning.
await check('GET /api/connections returns 200 with no token-key warning', async () => {
  const result = await request(userJar, '/api/connections');
  if (result.status !== 200) return fail(serverReason(result));
  if (result.json?.tokensReady === false) return fail('tokensReady is false; SYNTH_TOKEN_KEY is not set');
  if (/token key/i.test(result.text)) return fail('the answer mentions a missing token key');
  return ok('200, tokensReady');
});

// 3. Save, read back, stale baseVersion, then two saves at the same time.
await check('Skill save, read-back, stale baseVersion and two same-time saves', async () => {
  const created = await request(userJar, '/api/skills', { method: 'POST', body: { skill: skillDraft() } });
  if (created.status !== 200 || !created.json?.skill?.id) return fail(`the first save failed: ${serverReason(created)}`);
  let skill = created.json.skill;
  madeSkills.push({ id: skill.id, scope: 'personal', jar: userJar });
  if (skill.version !== 1) return fail(`the first save gave version ${skill.version}, not 1`);

  const read = await request(userJar, '/api/skills');
  if (read.status !== 200) return fail(`the read-back failed: ${serverReason(read)}`);
  const back = Array.isArray(read.json?.skills) ? read.json.skills.find((item) => item.id === skill.id) : null;
  if (!back) return fail('the saved skill is not in the list');
  if (back.instructions !== 'Reply with the word smoke.') return fail('the read-back text is different');

  const updated = await request(userJar, '/api/skills', {
    method: 'POST',
    body: { skill: { ...skill, instructions: 'Reply with the word smoke again.' }, baseVersion: 1 },
  });
  if (updated.status !== 200 || !updated.json?.skill) return fail(`the version 2 save failed: ${serverReason(updated)}`);
  skill = updated.json.skill;
  if (skill.version !== 2) return fail(`the second save gave version ${skill.version}, not 2`);

  const stale = await request(userJar, '/api/skills', {
    method: 'POST',
    body: { skill: { ...skill, instructions: 'Reply with an old base.' }, baseVersion: 1 },
  });
  if (stale.status !== 409 || stale.json?.conflict !== true) return fail(`a stale baseVersion gave ${serverReason(stale)}, not 409`);

  const content = { ...skill, instructions: 'Reply with the word smoke now.' };
  const [first, second] = await Promise.all([
    request(userJar, '/api/skills', { method: 'POST', body: { skill: content, baseVersion: 2 } }),
    request(userJar, '/api/skills', { method: 'POST', body: { skill: content, baseVersion: 2 } }),
  ]);
  const statuses = [first.status, second.status].sort((a, b) => a - b);
  const winner = [first, second].find((item) => item.status === 200);
  if (winner?.json?.skill?.id) skill = winner.json.skill;
  if (statuses[0] !== 200 || statuses[1] !== 409) {
    return fail(`two same-time saves gave ${statuses.join(' and ')}, not 200 and 409`);
  }
  return ok('read-back, 409 on a stale base, one 409 on a race');
});

// 4. The connection URL guard. Saving a connection is owner-only, so this needs the password.
for (const url of ['http://127.0.0.1/mcp', 'https://10.0.0.5/mcp', 'https://169.254.169.254/mcp']) {
  await check(`Saving a connection to ${url} is refused`, async () => {
    const login = await loginOwner();
    if (!login.ok) return fail(`the URL guard could not be reached: ${login.reason}`);
    const result = await request(ownerJar, '/api/connections', {
      method: 'POST',
      body: { connection: connectionDraft(`smoke-conn-${STAMP}-${url.includes('169.254') ? 'meta' : url.includes('10.0') ? 'private' : 'loopback'}`, url), baseVersion: 0 },
    });
    if (result.status === 400) return ok('400 from the URL guard');
    if (result.status === 200) {
      if (result.json?.connection?.id) madeConnections.push(result.json.connection.id);
      return fail('the server saved the connection');
    }
    return fail(`the server gave ${serverReason(result)}, not 400`);
  });
}

// 5. A cross-site POST must be refused.
const crossSiteCases = [
  ['/api/skills', { skill: skillDraft(), scope: 'personal' }],
  ['/api/design-systems', { system: designWithColour('#ffffff') }],
  ['/api/connections', { connection: connectionDraft(`smoke-cross-${STAMP}`, 'https://mcp.example.com/mcp') }],
];
for (const [path, body] of crossSiteCases) {
  await check(`Cross-site POST ${path} returns 403`, async () => {
    const result = await request(userJar, path, { method: 'POST', body, origin: 'https://evil.example' });
    if (result.status !== 403) return fail(`got ${serverReason(result)}, not 403`);
    if (path === '/api/skills' && result.json?.skill?.id) madeSkills.push({ id: result.json.skill.id, scope: 'personal', jar: userJar });
    return ok('403');
  });
}

// 6. Without the owner cookie the admin routes and the workspace write are refused.
await check('Admin routes return 401 without the owner cookie', async () => {
  const paths = ['/api/models', '/api/admin/providers', '/api/admin/data'];
  for (const path of paths) {
    const result = await request(otherJar, path);
    if (result.status !== 401) return fail(`${path} gave ${serverReason(result)}, not 401`);
  }
  return ok('401 on all three routes');
});

await check('A workspace-scope write returns 403 without the owner cookie', async () => {
  const result = await request(otherJar, '/api/skills', {
    method: 'POST',
    body: { scope: 'workspace', skill: skillDraft({ name: `smoke-workspace-${STAMP}`, scope: 'workspace' }) },
  });
  if (result.json?.skill?.id) madeSkills.push({ id: result.json.skill.id, scope: result.json.skill.scope || 'workspace', jar: otherJar });
  if (result.status !== 403) {
    console.log('  response JSON:', JSON.stringify(result.json));
    return fail(`got ${serverReason(result)}, not 403`);
  }
  return ok('403');
});

// 7. The owner can create a workspace skill; another browser reads it but cannot edit it.
await check('Owner workspace skill: another browser can read but not edit', async () => {
  const login = await loginOwner();
  if (!login.ok) return fail(`owner check skipped: ${login.reason}`);
  const name = `smoke-workspace-${STAMP}`;
  const created = await request(ownerJar, '/api/skills', {
    method: 'POST',
    body: { skill: skillDraft({ name, scope: 'workspace' }) },
  });
  if (created.status !== 200 || !created.json?.skill?.id) return fail(`the owner save failed: ${serverReason(created)}`);
  const skill = created.json.skill;
  madeSkills.push({ id: skill.id, scope: 'workspace', jar: ownerJar });

  const read = await request(otherJar, '/api/skills');
  if (read.status !== 200) return fail(`the other browser could not read: ${serverReason(read)}`);
  const seen = Array.isArray(read.json?.workspace) ? read.json.workspace.find((item) => item.id === skill.id) : null;
  if (!seen) return fail('the other browser did not see the workspace skill');

  const edit = await request(otherJar, '/api/skills', {
    method: 'POST',
    body: { skill: { ...seen, instructions: 'Changed by a visitor.' }, baseVersion: skill.version },
  });
  if (edit.status !== 403) return fail(`the other browser got ${serverReason(edit)}, not 403`);

  const removed = await request(ownerJar, '/api/skills?id=' + encodeURIComponent(skill.id) + '&scope=workspace', { method: 'DELETE' });
  if (removed.status !== 200) return fail(`the owner could not delete it: ${serverReason(removed)}`);
  madeSkills.splice(madeSkills.findIndex((item) => item.id === skill.id), 1);
  return ok('read by a second jar, 403 on its edit, then deleted');
});

// 8. A design system colour with url(...) must be refused.
await check('A design system with a url(...) colour returns 400', async () => {
  const result = await request(userJar, '/api/design-systems', {
    method: 'POST',
    body: { system: designWithColour('url(https://evil.example/x.png)') },
  });
  if (result.status !== 400) return fail(`got ${serverReason(result)}, not 400`);
  if (result.json?.system?.id) madeDesigns.push({ id: result.json.system.id, scope: 'personal', jar: userJar });
  return ok('400');
});

// Clean up everything the script made. A failed delete is reported, never hidden.
async function cleanup() {
  const leftovers = [];
  await loginOwner().catch(() => {});
  const remove = async (path, label, jar) => {
    const result = await request(jar, path, { method: 'DELETE' });
    if (result.status !== 200 && result.status !== 404) leftovers.push(`${label}: ${serverReason(result)}`);
    else if (result.status === 404) leftovers.push(`${label}: already gone`);
  };
  for (const item of madeSkills) {
    await remove(`/api/skills?id=${encodeURIComponent(item.id)}&scope=${item.scope}`, `skill ${item.id}`, item.jar);
  }
  for (const item of madeDesigns) {
    await remove(`/api/design-systems?id=${encodeURIComponent(item.id)}&scope=${item.scope}`, `design system ${item.id}`, item.jar);
  }
  for (const id of madeConnections) {
    const login = await loginOwner();
    if (!login.ok) { leftovers.push(`connection ${id}: ${login.reason}`); continue; }
    await remove(`/api/connections?id=${encodeURIComponent(id)}`, `connection ${id}`, ownerJar);
  }
  return leftovers;
}

const leftovers = await cleanup();
if (leftovers.length) {
  console.log(`\nCleanup problems:\n- ${leftovers.join('\n- ')}`);
} else {
  console.log('\nCleanup: no test data is left behind.');
}

const failed = results.filter((item) => !item.ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed.`);
if (failed) {
  console.log(`${failed} check${failed === 1 ? '' : 's'} failed.`);
  process.exitCode = 1;
}
