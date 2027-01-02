import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { authSaved, originRejected, send, readSavedBody } from '../../../lib/saved-api.js';
import { isSafeAvatarDataUrl } from '../../../lib/avatar.js';
import { subscribeAccount } from '../../../lib/subscribers.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_DISPLAY_NAME = 80;

function cleanDisplayName(value) {
  return String(value == null ? '' : value).trim().slice(0, MAX_DISPLAY_NAME);
}

function cleanAvatar(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return '';
  const url = String(value).trim();
  if (!isSafeAvatarDataUrl(url)) return null;
  return url;
}

export async function GET(request) {
  const blocked = await maintenanceApiBlock('/api/profile', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  // Keep the account on both email lists, even if the workspace page was skipped.
  try { await subscribeAccount(auth.user.email); } catch {}
  try {
    const { data, error } = await auth.supabase
      .from('profiles')
      .select('id, email, display_name, avatar_url, created_at, updated_at, last_active_at')
      .eq('id', auth.user.id)
      .maybeSingle();
    if (error) return send(auth.route, { error: 'Your profile could not be loaded. Try again.' }, 500);
    const profile = data || { id: auth.user.id, email: auth.user.email || null };
    return send(auth.route, { profile });
  } catch {
    return send(auth.route, { error: 'Your profile could not be loaded. Try again.' }, 500);
  }
}

export async function PATCH(request) {
  const blocked = await maintenanceApiBlock('/api/profile', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  const rejected = originRejected(request, auth.route);
  if (rejected) return rejected;

  const parsed = await readSavedBody(request, 320000);
  if (parsed.error) return send(auth.route, { error: parsed.error }, parsed.status || 400);

  const body = parsed.body;
  const updates = {};
  if (Object.prototype.hasOwnProperty.call(body, 'displayName')) {
    updates.display_name = cleanDisplayName(body.displayName) || null;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'avatarUrl')) {
    const avatar = cleanAvatar(body.avatarUrl);
    if (avatar === null) return send(auth.route, { error: 'That profile picture is not valid. Try another image.' }, 400);
    updates.avatar_url = avatar || null;
  }
  if (Object.keys(updates).length === 0) {
    return send(auth.route, { error: 'Nothing to update.' }, 400);
  }

  try {
    const { data, error } = await auth.supabase
      .from('profiles')
      .update(updates)
      .eq('id', auth.user.id)
      .select('id, email, display_name, avatar_url, created_at, updated_at, last_active_at')
      .maybeSingle();
    if (error) return send(auth.route, { error: 'Your profile could not be saved. Try again.' }, 500);
    return send(auth.route, { profile: data || { id: auth.user.id, ...updates } });
  } catch {
    return send(auth.route, { error: 'Your profile could not be saved. Try again.' }, 500);
  }
}