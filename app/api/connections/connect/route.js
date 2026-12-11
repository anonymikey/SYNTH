import { getConnection, deleteAccount, getAccount, logConnectionCall } from '../../../../lib/connection-store';
import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
import { allowConnectionRequest } from '../../../../lib/skills-rate';
import { readSkillsUser, requestOriginOk, skillsCookie, skillOwners } from '../../../../lib/skills-identity';
import { callbackUri, revokeToken, startAuthorization } from '../../../../lib/oauth-pkce';
import { openToken, tokensReady } from '../../../../lib/token-vault';

export const dynamic = 'force-dynamic';

const CROSS_SITE = 'This request came from another site. Reload the page and try again.';

function reply(body, status = 200, cookie = undefined) {
  return Response.json(body, { status, headers: cookie ? { 'Set-Cookie': cookie } : {} });
}

function originOf(request) {
  const url = new URL(request.url);
  const forwarded = String(request.headers.get('x-forwarded-host') || '').split(',')[0].trim();
  const proto = String(request.headers.get('x-forwarded-proto') || '').split(',')[0].trim() || url.protocol.replace(':', '');
  return `${proto}://${forwarded || request.headers.get('host') || url.host}`;
}

function ownersFor(request) {
  const owners = skillOwners(request);
  return { ...owners, cookie: readSkillsUser(request) ? undefined : skillsCookie(owners.user) };
}

// Starts the sign-in for one connection. The browser receives the provider URL only; the
// one-time state and the PKCE verifier stay on the server.
export async function POST(request) {
  const __maint = await maintenanceApiBlock('/api/connections/connect', request ?? null);
  if (__maint) return __maint;
  if (!requestOriginOk(request)) return reply({ ok: false, error: CROSS_SITE }, 403);
  const body = await request.json().catch(() => ({}));
  const owners = ownersFor(request);
  const gate = await allowConnectionRequest(owners.user, 'write');
  if (!gate.ok) return reply({ ok: false, error: 'Too many connection requests. Wait a minute and try again.' }, 429, owners.cookie);

  const connection = await getConnection(String(body?.connectionId || ''), owners.workspace).catch(() => null);
  if (!connection) return reply({ ok: false, error: 'That connection was not found.' }, 404, owners.cookie);
  if (connection.killed === true || connection.enabled === false) return reply({ ok: false, error: 'This connection is turned off.' }, 403, owners.cookie);
  if (connection.auth !== 'oauth') return reply({ ok: false, error: 'This connection needs no sign-in.' }, 400, owners.cookie);
  if (!tokensReady()) return reply({ ok: false, error: 'The server has no token key, so a sign-in cannot be stored. Ask the owner to set SYNTH_TOKEN_KEY.' }, 503, owners.cookie);

  const redirectUri = callbackUri(originOf(request));
  if (!redirectUri) return reply({ ok: false, error: 'The sign-in return address is not valid on this host.' }, 400, owners.cookie);

  const started = await startAuthorization({ connection, userId: owners.user, redirectUri });
  if (!started.ok) return reply({ ok: false, error: started.error }, started.status || 400, owners.cookie);
  return reply({ ok: true, url: started.url }, 200, owners.cookie);
}

// One-click disconnect: delete the stored token, then ask the provider to revoke it.
export async function DELETE(request) {
  const __maint = await maintenanceApiBlock('/api/connections/connect', request ?? null);
  if (__maint) return __maint;
  if (!requestOriginOk(request)) return reply({ ok: false, error: CROSS_SITE }, 403);
  const owners = ownersFor(request);
  const gate = await allowConnectionRequest(owners.user, 'write');
  if (!gate.ok) return reply({ ok: false, error: 'Too many connection requests. Wait a minute and try again.' }, 429, owners.cookie);

  const connectionId = new URL(request.url).searchParams.get('connectionId') || '';
  const connection = await getConnection(connectionId, owners.workspace).catch(() => null);
  if (!connection) return reply({ ok: false, error: 'That connection was not found.' }, 404, owners.cookie);

  const account = await getAccount(connectionId, owners.user).catch(() => null);
  let revoked = false;
  if (account?.sealedToken) {
    const token = openToken(account.sealedToken, { userId: owners.user, connectionId });
    if (token) {
      const result = await revokeToken({ connection, token }).catch(() => ({ ok: false }));
      revoked = result.ok === true;
    }
  }
  const removed = await deleteAccount(connectionId, { userId: owners.user });
  if (!removed.ok) return reply({ ok: false, error: removed.error }, removed.status || 400, owners.cookie);
  await logConnectionCall({ userId: owners.user, connectionId, connection: connection.name, tool: '(disconnect)', status: 'ok', bytes: 0, ms: 0 }).catch(() => {});
  return reply({ ok: true, deleted: connectionId, revoked }, 200, owners.cookie);
}
