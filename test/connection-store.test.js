import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accountKey,
  clearConsent,
  connectionKey,
  deleteAccount,
  deleteConnection,
  getAccount,
  getConnection,
  getConsent,
  listAccounts,
  listConnectionAudit,
  listConnections,
  listConsents,
  logConnectionCall,
  saveAccount,
  saveConnection,
  setConnectionKilled,
  setConsent,
  touchAccount,
} from '../lib/connection-store.js';
import { CONNECTION_LIMITS } from '../lib/connections.js';
import { sealToken } from '../lib/token-vault.js';

const KEY = 'a'.repeat(64);
let counter = 0;
const workspace = () => `ws_${Date.now()}_${counter++}`;
const user = () => `user_${Date.now()}_${counter++}`;

const draft = (overrides = {}) => ({
  name: `notes-${counter}`,
  url: 'https://mcp.example.com/mcp',
  auth: 'none',
  scopes: ['notes.read'],
  allowedTools: ['notes.list'],
  access: 'read',
  enabled: true,
  ...overrides,
});

test('a connection is saved, listed and updated with a new version', async () => {
  const ws = workspace();
  const created = await saveConnection(draft({ name: 'team-notes' }), { workspace: ws });
  assert.equal(created.ok, true);
  assert.match(created.connection.id, /^cn_[A-Za-z0-9_-]+$/);
  assert.equal(created.connection.version, 1);
  assert.equal(created.connection.killed, false);

  const listed = await listConnections(ws);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].name, 'team-notes');

  const updated = await saveConnection({ ...created.connection, scopes: ['notes.read', 'notes.meta'] }, { workspace: ws, baseVersion: 1 });
  assert.equal(updated.ok, true);
  assert.equal(updated.connection.id, created.connection.id);
  assert.equal(updated.connection.version, 2);
  assert.deepEqual(updated.connection.scopes, ['notes.read', 'notes.meta']);
});

test('a save built on an old version is refused and the stored connection stays', async () => {
  const ws = workspace();
  const created = await saveConnection(draft({ name: 'stale-notes' }), { workspace: ws });
  await saveConnection({ ...created.connection, scopes: ['notes.read', 'notes.meta'] }, { workspace: ws, baseVersion: 1 });
  const stale = await saveConnection({ ...created.connection, scopes: ['notes.read'] }, { workspace: ws, baseVersion: 1 });
  assert.equal(stale.ok, false);
  assert.equal(stale.status, 409);
  assert.equal(stale.conflict, true);
  assert.equal((await getConnection(created.connection.id, ws)).scopes.length, 2);
});

test('a connection name is unique in the workspace', async () => {
  const ws = workspace();
  assert.equal((await saveConnection(draft({ name: 'same-name' }), { workspace: ws })).ok, true);
  const duplicate = await saveConnection(draft({ name: 'same-name' }), { workspace: ws });
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.status, 409);
});

test('the owner kill switch turns every call off and back on', async () => {
  const ws = workspace();
  const created = await saveConnection(draft({ name: 'killed-notes' }), { workspace: ws });
  const off = await setConnectionKilled(created.connection.id, true, { workspace: ws });
  assert.equal(off.ok, true);
  assert.equal(off.connection.killed, true);
  assert.equal((await getConnection(created.connection.id, ws)).killed, true);

  const on = await setConnectionKilled(created.connection.id, false, { workspace: ws });
  assert.equal(on.connection.killed, false);

  const removed = await deleteConnection(created.connection.id, { workspace: ws });
  assert.equal(removed.ok, true);
  assert.equal(await getConnection(created.connection.id, ws), null);
});

test('one workspace keeps at most the connection cap', async () => {
  const ws = workspace();
  for (let index = 0; index < CONNECTION_LIMITS.servers; index += 1) {
    const result = await saveConnection(draft({ name: `cap-${index}` }), { workspace: ws });
    assert.equal(result.ok, true);
  }
  const extra = await saveConnection(draft({ name: 'cap-extra' }), { workspace: ws });
  assert.equal(extra.ok, false);
  assert.equal(extra.status, 409);
  assert.match(extra.error, /Remove one first/);
});

test('an account stores only a sealed token and lists without it', async () => {
  process.env.SYNTH_TOKEN_KEY = KEY;
  const me = user();
  const connectionId = 'cn_account1';
  const token = 'account-token-value-123456';
  const sealed = sealToken(token, { userId: me, connectionId });
  const saved = await saveAccount({ connectionId, userId: me, sealedToken: sealed, scopes: ['notes.read'], expiresAt: Date.now() + 60000 });
  assert.equal(saved.ok, true);
  assert.equal(saved.account.status, 'connected');
  assert.equal(JSON.stringify(saved.account).includes(token), false);

  const listed = await listAccounts(me);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].connectionId, connectionId);
  assert.equal(JSON.stringify(listed).includes(token), false);
  assert.equal(JSON.stringify(listed).includes('sealedToken'), false);

  const stored = await getAccount(connectionId, me);
  assert.equal(stored.sealedToken, sealed);

  assert.equal(await touchAccount(connectionId, me, 12345), true);
  assert.equal((await listAccounts(me))[0].lastUsedAt, 12345);

  const removed = await deleteAccount(connectionId, { userId: me });
  assert.equal(removed.ok, true);
  assert.equal(await getAccount(connectionId, me), null);
  assert.equal(await deleteAccount(connectionId, { userId: me }).then((r) => r.ok), false);

  // The account hash is per browser id, so another browser never sees this token.
  assert.equal(accountKey(me).includes(me), true);
  assert.equal(connectionKey('default').startsWith('connections:workspace:'), true);
});

test('every call leaves an audit row with who, connection, tool, size and status, and no token', async () => {
  const me = user();
  const row = await logConnectionCall({
    userId: me,
    connectionId: 'cn_audit1',
    connection: 'notes',
    tool: 'notes.list',
    status: 'ok',
    bytes: 512,
    ms: 42,
  });
  assert.match(row.who, /^user-[0-9a-f]{8}$/);
  assert.equal(row.status, 'ok');
  assert.equal(row.bytes, 512);
  assert.equal(JSON.stringify(row).includes('token'), false);

  const rows = await listConnectionAudit(5);
  assert.equal(rows[0].tool, 'notes.list');
  assert.equal(rows[0].ms, 42);
});

test('an audit row holds no argument, no result body and no secret', async () => {
  const secret = 'access-token-value-abcdef123456';
  const row = await logConnectionCall({
    userId: 'someone',
    connectionId: 'cn_none',
    connection: 'notes',
    tool: 'notes.list',
    status: 'error',
    ms: 1,
    bytes: 0,
    error: `Bearer ${secret} was refused`,
    args: { query: 'the private query' },
    result: 'the full result body',
  });
  assert.deepEqual(Object.keys(row).sort(), ['bytes', 'connection', 'connectionId', 'error', 'ms', 'status', 'tool', 'ts', 'who']);
  const text = JSON.stringify(row);
  assert.equal(text.includes(secret), false);
  assert.equal(text.includes('[token]'), true);
  assert.equal(text.includes('the private query'), false);
  assert.equal(text.includes('the full result body'), false);
});

test('a consent belongs to one user and one server address', async () => {
  const me = user();
  const connectionId = 'cn_consent1';
  assert.equal(await getConsent(connectionId, me), null);
  assert.equal((await setConsent(connectionId, me, { url: 'https://mcp.example.com/mcp' })).ok, true);
  const stored = await getConsent(connectionId, me);
  assert.equal(stored.url, 'https://mcp.example.com/mcp');
  assert.ok(stored.at > 0);
  assert.equal(await getConsent(connectionId, user()), null, 'another browser has no consent');
  assert.equal((await listConsents(me)).length, 1);
  assert.equal(JSON.stringify(await listConsents(me)).includes('query'), false);
  assert.equal((await clearConsent(connectionId, me)).ok, true);
  assert.equal(await getConsent(connectionId, me), null);
});
