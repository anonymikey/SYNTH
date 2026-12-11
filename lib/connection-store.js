// Server-side storage for connections. Same rules as skills and design systems:
// one field per item, a version check, unique names in the workspace, a cap, and one write at a time.
// A connection record is owner-only and holds no token. Accounts hold the sealed token only.
import { randomBytes } from 'node:crypto';
import { claimTemp, getTemp, hashDelField, hashGetAllJSON, hashPutVersioned, listJSON, pushCapped, releaseTemp } from './db.js';
import { CONNECTION_LIMITS, normalizeConnection, toolAllowed } from './connections.js';
import { withLock } from './scope-lock.js';
import { redactTokenText, userRef } from './token-vault.js';

const TTL = 365 * 24 * 60 * 60;
const clean = (owner) => String(owner || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

export const connectionKey = (workspace) => `connections:workspace:${clean(workspace) || 'unknown'}`;
export const connectionNameKey = (workspace, name) => `${connectionKey(workspace)}:name:${String(name || '')}`;
export const accountKey = (userId) => `connaccounts:personal:${clean(userId) || 'unknown'}`;
export const consentKey = (userId) => `connconsent:personal:${clean(userId) || 'unknown'}`;
export const AUDIT_KEY = 'connlog';

const clip = (value, limit) => { const text = String(value ?? ''); return text.length > limit ? `${text.slice(0, limit - 1)}…` : text; };

// The browser gets these fields only. A sealed token is never in this shape.
export function publicConnection(connection) {
  if (!connection) return null;
  return {
    id: connection.id,
    name: connection.name,
    url: connection.url,
    auth: connection.auth,
    clientId: connection.clientId || '',
    clientSecretEnv: connection.clientSecretEnv || '',
    authorizationEndpoint: connection.authorizationEndpoint || '',
    tokenEndpoint: connection.tokenEndpoint || '',
    revocationEndpoint: connection.revocationEndpoint || '',
    scopes: Array.isArray(connection.scopes) ? connection.scopes : [],
    allowedTools: Array.isArray(connection.allowedTools) ? connection.allowedTools : [],
    access: connection.access,
    enabled: connection.enabled !== false,
    killed: connection.killed === true,
    version: connection.version,
    createdAt: connection.createdAt,
    updatedAt: connection.updatedAt,
  };
}

export function publicAccount(account) {
  if (!account) return null;
  return {
    connectionId: account.connectionId,
    status: account.status === 'connected' ? 'connected' : 'error',
    scopes: Array.isArray(account.scopes) ? account.scopes : [],
    accountLabel: clip(account.accountLabel || '', 60),
    connectedAt: Number(account.connectedAt) || 0,
    lastUsedAt: Number(account.lastUsedAt) || 0,
    tokenExpiresAt: Number(account.tokenExpiresAt) || 0,
  };
}

export async function listConnections(workspace) {
  const rows = await hashGetAllJSON(connectionKey(workspace));
  return Object.values(rows)
    .map((item) => normalizeConnection(item))
    .filter((result) => result.ok)
    .map((result) => result.connection)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getConnection(id, workspace) {
  const target = String(id || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(target)) return null;
  return (await listConnections(workspace)).find((item) => item.id === target) || null;
}

const conflict = (name) => ({
  ok: false,
  status: 409,
  error: `A connection named “${name}” already exists in this workspace. Choose another name.`,
});

export async function saveConnection(input, { workspace, baseVersion } = {}) {
  const result = normalizeConnection(input);
  if (!result.ok) return { ...result, status: result.status || 400 };
  const wanted = result.connection;
  return withLock(connectionKey(workspace), async () => {
    const list = await listConnections(workspace);
    const existing = wanted.id ? list.find((item) => item.id === wanted.id) : null;
    if (wanted.id && !existing) return { ok: false, status: 404, error: 'That connection was not found. Reload the list and try again.' };
    if (list.some((item) => item.name === wanted.name && item.id !== (existing?.id || ''))) return conflict(wanted.name);
    if (!existing && list.length >= CONNECTION_LIMITS.servers) {
      return { ok: false, status: 409, error: `You can keep ${CONNECTION_LIMITS.servers} connections. Remove one first.` };
    }
    const expected = existing ? (Number.isInteger(baseVersion) && baseVersion >= 0 ? baseVersion : existing.version) : 0;
    const now = Date.now();
    const saved = {
      ...wanted,
      id: existing?.id || `cn_${randomBytes(9).toString('base64url')}`,
      // The kill switch belongs to the owner and keeps its state across edits.
      killed: existing ? existing.killed === true : wanted.killed === true,
      version: existing ? existing.version + 1 : 1,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      // A changed server or tool list must be listed again before it is called.
      allowedTools: wanted.allowedTools.filter((name) => toolAllowed(wanted, name)),
    };
    if (!existing || existing.name !== wanted.name) {
      const claimed = await claimTemp(connectionNameKey(workspace, wanted.name), saved.id, TTL);
      if (!claimed) {
        const holder = await getTemp(connectionNameKey(workspace, wanted.name));
        if (holder !== saved.id) return conflict(wanted.name);
      }
    }
    const written = await hashPutVersioned(connectionKey(workspace), saved.id, expected, saved);
    if (!written) {
      if (!existing) await releaseTemp(connectionNameKey(workspace, wanted.name), saved.id).catch(() => false);
      return { ok: false, status: 409, conflict: true, error: 'This connection changed since you opened it. Reload the list and try again.' };
    }
    if (existing && existing.name !== wanted.name) {
      await releaseTemp(connectionNameKey(workspace, existing.name), existing.id).catch(() => false);
    }
    return { ok: true, connection: publicConnection(saved) };
  });
}

// The owner can stop every call on one connection at once.
export async function setConnectionKilled(id, killed, { workspace } = {}) {
  return withLock(connectionKey(workspace), async () => {
    const found = await getConnection(id, workspace);
    if (!found) return { ok: false, status: 404, error: 'That connection was not found.' };
    const next = { ...found, killed: killed === true, version: found.version + 1, updatedAt: Date.now() };
    const written = await hashPutVersioned(connectionKey(workspace), found.id, found.version, next);
    if (!written) return { ok: false, status: 409, conflict: true, error: 'This connection changed. Reload and try again.' };
    return { ok: true, connection: publicConnection(next) };
  });
}

export async function deleteConnection(id, { workspace } = {}) {
  const target = String(id || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(target)) return { ok: false, status: 400, error: 'That connection id is not valid.' };
  return withLock(connectionKey(workspace), async () => {
    const found = await getConnection(target, workspace);
    if (!found) return { ok: false, status: 404, error: 'That connection was not found.' };
    await hashDelField(connectionKey(workspace), target);
    await releaseTemp(connectionNameKey(workspace, found.name), found.id).catch(() => false);
    return { ok: true, deleted: target };
  });
}

export async function listAccounts(userId) {
  const rows = await hashGetAllJSON(accountKey(userId));
  return Object.values(rows).map(publicAccount).filter(Boolean);
}

// The stored record, with its sealed token. Only the server runtime may call this.
export async function getAccount(connectionId, userId) {
  const target = String(connectionId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(target)) return null;
  const rows = await hashGetAllJSON(accountKey(userId));
  return rows[target] || null;
}

export async function saveAccount({ connectionId, userId, sealedToken, sealedRefresh = '', scopes = [], expiresAt = 0, accountLabel = '', status = 'connected' } = {}) {
  const target = String(connectionId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(target)) return { ok: false, status: 400, error: 'That connection id is not valid.' };
  if (!userId || !sealedToken) return { ok: false, status: 400, error: 'The account could not be saved.' };
  return withLock(accountKey(userId), async () => {
    const existing = await getAccount(target, userId);
    const now = Date.now();
    const record = {
      connectionId: target,
      status: status === 'connected' ? 'connected' : 'error',
      sealedToken,
      sealedRefresh: sealedRefresh || '',
      scopes: Array.isArray(scopes) ? scopes.slice(0, 20) : [],
      accountLabel: clip(accountLabel, 60),
      tokenExpiresAt: Number(expiresAt) || 0,
      connectedAt: existing?.connectedAt || now,
      lastUsedAt: Number(existing?.lastUsedAt) || 0,
      version: (Number(existing?.version) || 0) + 1,
      updatedAt: now,
    };
    const written = await hashPutVersioned(accountKey(userId), target, Number(existing?.version) || 0, record);
    if (!written) return { ok: false, status: 409, conflict: true, error: 'This account changed. Reload and try again.' };
    return { ok: true, account: publicAccount(record) };
  });
}

export async function touchAccount(connectionId, userId, now = Date.now()) {
  const existing = await getAccount(connectionId, userId);
  if (!existing) return false;
  const next = { ...existing, lastUsedAt: now, updatedAt: now, version: (Number(existing.version) || 0) + 1 };
  const written = await hashPutVersioned(accountKey(userId), String(connectionId), Number(existing.version) || 0, next);
  return written;
}

// Disconnect deletes the stored token. The caller may revoke it at the provider first.
export async function deleteAccount(connectionId, { userId } = {}) {
  const target = String(connectionId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(target)) return { ok: false, status: 400, error: 'That connection id is not valid.' };
  return withLock(accountKey(userId), async () => {
    const existing = await getAccount(target, userId);
    if (!existing) return { ok: false, status: 404, error: 'This service is not connected in this browser.' };
    await hashDelField(accountKey(userId), target);
    return { ok: true, deleted: target, sealedRefresh: existing.sealedRefresh || '' };
  });
}

// A user accepts one connection before its first call. The accepted server address is kept, so a
// changed server address asks for a new acceptance. No argument, result or token is stored here.
export async function getConsent(connectionId, userId) {
  const target = String(connectionId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(target) || !userId) return null;
  const rows = await hashGetAllJSON(consentKey(userId)).catch(() => ({}));
  const row = rows[target];
  if (!row) return null;
  return { connectionId: target, url: String(row.url || ''), at: Number(row.at) || 0 };
}

export async function setConsent(connectionId, userId, { url } = {}) {
  const target = String(connectionId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(target) || !userId) return { ok: false, status: 400, error: 'That connection id is not valid.' };
  return withLock(consentKey(userId), async () => {
    const rows = await hashGetAllJSON(consentKey(userId)).catch(() => ({}));
    const existing = rows[target];
    const expected = Number(existing?.version) || 0;
    const record = { url: String(url || ''), at: Date.now(), version: expected + 1 };
    const written = await hashPutVersioned(consentKey(userId), target, expected, record);
    if (!written) return { ok: false, status: 409, conflict: true, error: 'This connection changed. Reload and try again.' };
    return { ok: true, consent: { connectionId: target, url: record.url, at: record.at } };
  });
}

export async function clearConsent(connectionId, userId) {
  const target = String(connectionId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(target) || !userId) return { ok: false, status: 400, error: 'That connection id is not valid.' };
  return withLock(consentKey(userId), async () => {
    await hashDelField(consentKey(userId), target);
    return { ok: true, connectionId: target };
  });
}

export async function listConsents(userId) {
  if (!userId) return [];
  const rows = await hashGetAllJSON(consentKey(userId)).catch(() => ({}));
  return Object.entries(rows).map(([connectionId, row]) => ({ connectionId, url: String(row?.url || ''), at: Number(row?.at) || 0 }));
}

// One audit row per call: who, connection, tool, time, result size and status.
// It never holds a token, an argument or a result body. A token-like string is removed as well.
export async function logConnectionCall(entry = {}) {
  const safe = (value, limit) => clip(redactTokenText(String(value ?? '').replace(/[\r\n]+/g, ' ')).slice(0, 500), limit);
  const row = {
    ts: Number(entry.ts) || Date.now(),
    who: entry.who || userRef(entry.userId),
    connectionId: safe(entry.connectionId, 64),
    connection: safe(entry.connection, 60),
    tool: safe(entry.tool, 64),
    status: entry.status === 'ok' ? 'ok' : 'error',
    ms: Math.max(0, Math.min(Number(entry.ms) || 0, 120000)),
    bytes: Math.max(0, Math.min(Number(entry.bytes) || 0, 10 * 1024 * 1024)),
    ...(entry.error ? { error: clip(redactTokenText(String(entry.error).replace(/[\r\n]+/g, ' '), []), 120) } : {}),
  };
  try { await pushCapped(AUDIT_KEY, row, CONNECTION_LIMITS.audit); } catch { /* the call still counts */ }
  return row;
}

export async function listConnectionAudit(limit = 50) {
  const size = Math.max(1, Math.min(Number(limit) || 50, 200));
  try { return await listJSON(AUDIT_KEY, size); } catch { return []; }
}
