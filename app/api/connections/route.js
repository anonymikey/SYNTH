import { isAdmin, ownerConfigured } from '../../../lib/auth.js';
import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { persistent } from '../../../lib/db.js';
import { clearConsent, deleteAccount, deleteConnection, getAccount, getConnection, listAccounts, listConnectionAudit, listConnections, listConsents, logConnectionCall, publicConnection, saveConnection, setConnectionKilled, setConsent } from '../../../lib/connection-store.js';
import { isReadTool } from '../../../lib/connections.js';
import { listMcpTools } from '../../../lib/mcp-client.js';
import { allowConnectionRequest } from '../../../lib/skills-rate.js';
import { readSkillsUser, requestOriginOk, skillsCookie, skillOwners, workspaceConfigured } from '../../../lib/skills-identity.js';
import { openToken, tokensReady } from '../../../lib/token-vault.js';
import { revokeToken } from '../../../lib/oauth-pkce.js';

export const dynamic = 'force-dynamic';

const MAX_BODY = 60000;
const CROSS_SITE = 'This request came from another site. Reload the page and try again.';
const OWNER_ONLY = 'Only the workspace owner can change a connection.';

function reply(body, status = 200, cookie, headers = {}) {
  return Response.json(body, { status, headers: { ...(cookie ? { 'Set-Cookie': cookie } : {}), ...headers } });
}

function ownersFor(request) {
  const owners = skillOwners(request);
  return { ...owners, cookie: readSkillsUser(request) ? undefined : skillsCookie(owners.user) };
}

function tooMany(gate, cookie) {
  return reply({ ok: false, error: 'Too many connection requests. Wait a minute and try again.' }, 429, cookie, { 'Retry-After': String(gate.retryAfter) });
}

export async function GET(request) {
  const __maint = await maintenanceApiBlock('/api/connections', request ?? null);
  if (__maint) return __maint;
  try {
    const owners = ownersFor(request);
    const gate = await allowConnectionRequest(owners.user, 'read');
    if (!gate.ok) return tooMany(gate, owners.cookie);
    const [connections, accounts, consents] = await Promise.all([
      workspaceConfigured() ? listConnections(owners.workspace) : Promise.resolve([]),
      listAccounts(owners.user),
      listConsents(owners.user),
    ]);
    const owner = (await isAdmin(request));
    return reply({
      ok: true,
      connections: connections.map(publicConnection),
      accounts,
      consents,
      audit: owner ? await listConnectionAudit(40) : [],
      canManageWorkspace: owner,
      ownerConfigured: ownerConfigured(),
      persistent,
      // Without a server key no sign-in token can be stored, so OAuth connections cannot be used.
      tokensReady: tokensReady(),
      readOnly: true,
    }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'Connections could not be loaded. Try again.' }, 500);
  }
}

// Disconnect deletes the stored token here and asks the provider to revoke it.
async function disconnect(connectionId, { userId, workspace }) {
  const connection = (await listConnections(workspace)).find((item) => item.id === connectionId);
  if (!connection) return { ok: false, status: 404, error: 'That connection was not found.' };
  const account = await getAccount(connectionId, userId);
  let revoked = false;
  if (account?.sealedToken) {
    const token = openToken(account.sealedToken, { userId, connectionId });
    if (token) {
      const result = await revokeToken({ connection, token }).catch(() => ({ ok: false }));
      revoked = result.ok === true;
    }
  }
  const removed = await deleteAccount(connectionId, { userId });
  if (!removed.ok) return removed;
  await logConnectionCall({
    userId,
    connectionId,
    connection: connection.name,
    tool: '(disconnect)',
    status: 'ok',
    bytes: 0,
    ms: 0,
  }).catch(() => {});
  return { ok: true, deleted: connectionId, revoked };
}

export async function POST(request) {
  const __maint = await maintenanceApiBlock('/api/connections', request ?? null);
  if (__maint) return __maint;
  if (!requestOriginOk(request)) return reply({ ok: false, error: CROSS_SITE }, 403);
  let raw = '';
  try { raw = await request.text(); } catch { return reply({ ok: false, error: 'The connection data could not be read.' }, 400); }
  if (raw.length > MAX_BODY) return reply({ ok: false, error: 'That connection is too large.' }, 413);
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { return reply({ ok: false, error: 'The connection data is not valid JSON.' }, 400); }

  const owners = ownersFor(request);
  const action = String(body?.action || 'save');

  if (action === 'disconnect') {
    const gate = await allowConnectionRequest(owners.user, 'write');
    if (!gate.ok) return tooMany(gate, owners.cookie);
    const result = await disconnect(String(body?.connectionId || ''), { userId: owners.user, workspace: owners.workspace }).catch(() => ({ ok: false, status: 500, error: 'This service could not be disconnected. Try again.' }));
    if (!result.ok) return reply({ ok: false, error: result.error }, result.status || 400, owners.cookie);
    return reply({ ok: true, deleted: result.deleted, revoked: result.revoked }, 200, owners.cookie);
  }

  // The acceptance belongs to this user: their request text may leave SYNTH for this server.
  if (action === 'consent') {
    const gate = await allowConnectionRequest(owners.user, 'write');
    if (!gate.ok) return tooMany(gate, owners.cookie);
    const connection = await getConnection(String(body?.connectionId || ''), owners.workspace).catch(() => null);
    if (!connection) return reply({ ok: false, error: 'That connection was not found.' }, 404, owners.cookie);
    if (body?.accept !== true) {
      const withdrawn = await clearConsent(connection.id, owners.user);
      if (!withdrawn.ok) return reply({ ok: false, error: withdrawn.error }, withdrawn.status || 400, owners.cookie);
      return reply({ ok: true, consent: null }, 200, owners.cookie);
    }
    const accepted = await setConsent(connection.id, owners.user, { url: connection.url });
    if (!accepted.ok) return reply({ ok: false, error: accepted.error, conflict: Boolean(accepted.conflict) }, accepted.status || 400, owners.cookie);
    return reply({ ok: true, consent: accepted.consent }, 200, owners.cookie);
  }

  // Reads the server's own tool list so the owner can allow the read-only names.
  if (action === 'tools') {
    const gate = await allowConnectionRequest(owners.user, 'read');
    if (!gate.ok) return tooMany(gate, owners.cookie);
    const connection = await getConnection(String(body?.connectionId || ''), owners.workspace).catch(() => null);
    if (!connection) return reply({ ok: false, error: 'That connection was not found.' }, 404, owners.cookie);
    if (connection.killed === true || connection.enabled === false) return reply({ ok: false, error: 'This connection is turned off.' }, 403, owners.cookie);
    let accessToken = '';
    if (connection.auth === 'oauth') {
      if (!tokensReady()) return reply({ ok: false, error: 'The server has no token key, so a sign-in cannot be stored. Ask the owner to set SYNTH_TOKEN_KEY.' }, 503, owners.cookie);
      const account = await getAccount(connection.id, owners.user).catch(() => null);
      accessToken = account ? openToken(account.sealedToken, { userId: owners.user, connectionId: connection.id }) : null;
      if (!accessToken) return reply({ ok: false, error: 'Connect this service first, then load its tools.' }, 400, owners.cookie);
    }
    const listed = await listMcpTools({ connection, accessToken, ignoreAllowList: true, timeoutMs: 6000 }).catch(() => ({ ok: false }));
    if (!listed.ok) return reply({ ok: false, error: 'This server did not share its tool list. Try again later.' }, 502, owners.cookie);
    const readTools = listed.tools
      .filter((tool) => isReadTool(tool.name))
      .slice(0, 25)
      .map((tool) => ({ name: tool.name, description: tool.description }));
    return reply({ ok: true, tools: listed.tools.map((tool) => tool.name), readTools }, 200, owners.cookie);
  }

  // Registry changes belong to the workspace owner only.
  if (!(await isAdmin(request))) return reply({ ok: false, error: OWNER_ONLY }, 403);
  const gate = await allowConnectionRequest(owners.user, 'write');
  if (!gate.ok) return tooMany(gate, owners.cookie);

  try {
    if (action === 'kill') {
      const result = await setConnectionKilled(String(body?.connectionId || ''), body?.killed === true, { workspace: owners.workspace });
      if (!result.ok) return reply({ ok: false, error: result.error, conflict: Boolean(result.conflict) }, result.status || 400, owners.cookie);
      return reply({ ok: true, connection: result.connection }, 200, owners.cookie);
    }
    const result = await saveConnection(body?.connection || {}, {
      workspace: owners.workspace,
      baseVersion: Number.isInteger(body?.baseVersion) ? body.baseVersion : undefined,
    });
    if (!result.ok) return reply({ ok: false, error: result.error, conflict: Boolean(result.conflict) }, result.status || 400, owners.cookie);
    return reply({ ok: true, connection: result.connection }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'The connection could not be saved. Try again.' }, 500, owners.cookie);
  }
}

export async function DELETE(request) {
  const __maint = await maintenanceApiBlock('/api/connections', request ?? null);
  if (__maint) return __maint;
  if (!requestOriginOk(request)) return reply({ ok: false, error: CROSS_SITE }, 403);
  if (!(await isAdmin(request))) return reply({ ok: false, error: OWNER_ONLY }, 403);
  const owners = ownersFor(request);
  const gate = await allowConnectionRequest(owners.user, 'write');
  if (!gate.ok) return tooMany(gate, owners.cookie);
  const id = new URL(request.url).searchParams.get('id') || '';
  try {
    const result = await deleteConnection(id, { workspace: owners.workspace });
    if (!result.ok) return reply({ ok: false, error: result.error }, result.status || 400, owners.cookie);
    return reply({ ok: true, deleted: result.deleted }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'The connection could not be removed. Try again.' }, 500, owners.cookie);
  }
}
