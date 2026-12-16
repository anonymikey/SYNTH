import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { authSaved, originRejected, send } from '../../../lib/saved-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const blocked = await maintenanceApiBlock('/api/account', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  try { await auth.supabase.rpc('touch_profile', { p_mode: 'account' }); } catch {}
  return send(auth.route, { ok: true, userId: auth.user.id });
}

export async function DELETE(request) {
  const blocked = await maintenanceApiBlock('/api/account', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  const rejected = originRejected(request, auth.route);
  if (rejected) return rejected;
  try {
    const { error } = await auth.supabase.rpc('delete_account');
    if (error) {
      // Fall back to the alternate function name used by older migrations.
      const fallback = await auth.supabase.rpc('delete_user');
      if (fallback.error) return send(auth.route, { error: 'Your account could not be deleted. Try again.' }, 500);
    }
  } catch {
    return send(auth.route, { error: 'Your account could not be deleted. Try again.' }, 500);
  }
  try { await auth.supabase.auth.signOut({ scope: 'local' }); } catch {}
  const response = send(auth.route, { ok: true }, 200);
  for (const { name } of request.cookies?.getAll?.() || []) {
    if (/^sb-.*-auth-token(\.\d+)?$/.test(name)) response.cookies.set(name, '', { maxAge: 0, path: '/' });
  }
  return response;
}
