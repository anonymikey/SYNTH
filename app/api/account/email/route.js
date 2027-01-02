import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
import { authSaved, originRejected, send, readSavedBody } from '../../../../lib/saved-api.js';
import { readAccountTopics, setAccountTopics } from '../../../../lib/subscribers.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Settings asks for the current email choices of the signed-in account.
export async function GET(request) {
  const blocked = await maintenanceApiBlock('/api/account/email', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  try {
    const result = await readAccountTopics(auth.user.email);
    if (!result.ok) return send(auth.route, { error: 'Your email choices could not be loaded.' }, 500);
    return send(auth.route, { ok: true, updates: result.updates, status: result.status });
  } catch {
    return send(auth.route, { error: 'Your email choices could not be loaded.' }, 500);
  }
}

// Settings turns Dev update mail or status mail on or off for the signed-in account.
export async function POST(request) {
  const blocked = await maintenanceApiBlock('/api/account/email', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  const rejected = originRejected(request, auth.route);
  if (rejected) return rejected;
  const parsed = await readSavedBody(request, 2000);
  if (parsed.error) return send(auth.route, { error: parsed.error }, parsed.status || 400);
  const topics = [];
  if (parsed.body.updates === true) topics.push('updates');
  if (parsed.body.status === true) topics.push('status');
  try {
    const result = await setAccountTopics(auth.user.email, topics);
    if (!result.ok && result.error === 'invalid_email') return send(auth.route, { error: 'This account has no email address.' }, 400);
    if (!result.ok) return send(auth.route, { error: 'Your email choices could not be saved.' }, 500);
    return send(auth.route, { ok: true, updates: result.updates, status: result.status });
  } catch {
    return send(auth.route, { error: 'Your email choices could not be saved.' }, 500);
  }
}
