import { getConnection, saveAccount } from '../../../../lib/connection-store';
import { connectionPage, refusalMessage } from '../../../../lib/connection-page';
import { callbackUri, exchangeCode, finishAuthorization } from '../../../../lib/oauth-pkce';
import { readSkillsUser, skillOwners } from '../../../../lib/skills-identity';
import { sealToken, tokensReady } from '../../../../lib/token-vault';

export const dynamic = 'force-dynamic';

const originOf = (request) => {
  const url = new URL(request.url);
  const forwarded = String(request.headers.get('x-forwarded-host') || '').split(',')[0].trim();
  const proto = String(request.headers.get('x-forwarded-proto') || '').split(',')[0].trim() || url.protocol.replace(':', '');
  return `${proto}://${forwarded || request.headers.get('host') || url.host}`;
};

const page = (title, message, status = 200, link = '/app') => connectionPage({ title, message, status, link });

// The provider sends the browser back here. The state is consumed once, the browser id and the
// exact return address must match, and the token is sealed before it is stored. No token is
// written to the page, the URL, or a log. The provider's own error code is shown as escaped text.
export async function GET(request) {
  const url = new URL(request.url);
  const state = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code') || '';
  const refused = url.searchParams.get('error') || '';
  if (refused) return page('Sign-in was cancelled', refusalMessage(refused), 400);

  const owners = skillOwners(request);
  if (!readSkillsUser(request)) return page('Sign-in could not be completed', 'This sign-in belongs to another browser. Start again in this browser.', 403);

  const redirectUri = callbackUri(originOf(request));
  const finished = await finishAuthorization({ state, userId: owners.user, redirectUri, code });
  if (!finished.ok) return page('Sign-in could not be completed', finished.error, finished.status || 400);

  const connection = await getConnection(finished.pending.connectionId, owners.workspace).catch(() => null);
  if (!connection) return page('Sign-in could not be completed', 'That connection was removed. Ask the workspace owner to add it again.', 404);
  if (connection.enabled === false || connection.killed === true) return page('Sign-in could not be completed', 'That connection is turned off.', 403);
  if (!tokensReady()) return page('Sign-in could not be completed', 'The server has no token key, so the sign-in was not stored. Ask the owner to set SYNTH_TOKEN_KEY.', 503);

  const exchanged = await exchangeCode({ connection, code, verifier: finished.pending.verifier, redirectUri });
  if (!exchanged.ok) return page('Sign-in could not be completed', exchanged.error, 502);

  // The user id and the connection id are bound into the record, so it cannot be moved.
  const sealedToken = sealToken(exchanged.accessToken, { userId: owners.user, connectionId: connection.id });
  const sealedRefresh = exchanged.refreshToken ? sealToken(exchanged.refreshToken, { userId: owners.user, connectionId: connection.id }) : '';
  if (!sealedToken) return page('Sign-in could not be completed', 'The sign-in could not be stored securely. Ask the owner to check SYNTH_TOKEN_KEY.', 503);

  const saved = await saveAccount({
    connectionId: connection.id,
    userId: owners.user,
    sealedToken,
    sealedRefresh: sealedRefresh || '',
    scopes: exchanged.scopes.length ? exchanged.scopes : connection.scopes,
    expiresAt: exchanged.expiresAt,
    accountLabel: connection.name,
  }).catch(() => ({ ok: false, error: 'The sign-in could not be stored. Try again.' }));
  if (!saved.ok) return page('Sign-in could not be completed', saved.error, 500);

  return page('Connected', `${connection.name} is connected. Only its read-only tools are used. You can close this page.`);
}
