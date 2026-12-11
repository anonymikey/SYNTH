import { getConnection, saveAccount } from '../../../../lib/connection-store';
import { callbackUri, exchangeCode, finishAuthorization } from '../../../../lib/oauth-pkce';
import { readSkillsUser, skillOwners } from '../../../../lib/skills-identity';
import { sealToken, tokensReady } from '../../../../lib/token-vault';

export const dynamic = 'force-dynamic';

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function page(title, message, status = 200, link = '/app') {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · SYNTHCODE</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05070f;color:#e9eeff;font:16px/1.6 system-ui,sans-serif}main{max-width:520px;padding:32px;border:1px solid rgba(130,160,255,.25);border-radius:16px;background:rgba(16,22,46,.7)}h1{font-size:20px;margin:0 0 10px}p{margin:0 0 18px;color:#9eaacb}a{color:#22d3ee}</style></head><body><main><h1>${escape(title)}</h1><p>${escape(message)}</p><a href="${escape(link)}">Return to SYNTHCODE</a></main></body></html>`;
  return new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

const originOf = (request) => {
  const url = new URL(request.url);
  const forwarded = String(request.headers.get('x-forwarded-host') || '').split(',')[0].trim();
  const proto = String(request.headers.get('x-forwarded-proto') || '').split(',')[0].trim() || url.protocol.replace(':', '');
  return `${proto}://${forwarded || request.headers.get('host') || url.host}`;
};

// The provider sends the browser back here. The state is consumed once, the browser id and the
// exact return address must match, and the token is sealed before it is stored. No token is
// written to the page, the URL, or a log.
export async function GET(request) {
  const url = new URL(request.url);
  const state = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code') || '';
  const refused = url.searchParams.get('error') || '';
  if (refused) return page('Sign-in was cancelled', 'The service did not allow the sign-in. Nothing was connected.', 400);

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

  const sealedToken = sealToken(exchanged.accessToken);
  const sealedRefresh = exchanged.refreshToken ? sealToken(exchanged.refreshToken) : '';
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
