import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
import { authSaved, send } from '../../../../lib/saved-api.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const blocked = await maintenanceApiBlock('/api/account/export', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  try {
    const [chatsRes, projectsRes, profileRes] = await Promise.all([
      auth.supabase.from('chats').select('id, title, messages, created_at, updated_at').eq('user_id', auth.user.id),
      auth.supabase.from('projects').select('id, title, language, files, dirs, history, created_at, updated_at').eq('user_id', auth.user.id),
      auth.supabase.from('profiles').select('display_name, avatar_url').eq('id', auth.user.id).maybeSingle(),
    ]);
    const payload = {
      exportedAt: new Date().toISOString(),
      account: { id: auth.user.id, email: auth.user.email || '' },
      profile: profileRes.data || null,
      chats: Array.isArray(chatsRes.data) ? chatsRes.data : [],
      projects: Array.isArray(projectsRes.data) ? projectsRes.data : [],
    };
    return send(auth.route, payload);
  } catch {
    return send(auth.route, { error: 'Your account data could not be exported. Try again.' }, 500);
  }
}