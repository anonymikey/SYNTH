import { redirect } from 'next/navigation';
import WorkspaceClient from './WorkspaceClient';
import { getCurrentUser, createSupabaseServerClient } from '../../lib/supabase/server';
import { supabaseConfig } from '../../lib/supabase/config';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }) {
  if (!supabaseConfig()) redirect('/login?error=unavailable');
  const user = await getCurrentUser();
  if (!user) {
    const params = await searchParams;
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params || {})) {
      if (Array.isArray(value)) value.forEach((item) => query.append(key, item));
      else if (value != null) query.set(key, String(value));
    }
    const next = '/app' + (query.toString() ? `?${query}` : '');
    redirect(`/signup?next=${encodeURIComponent(next)}`);
  }
  let profile = null;
  try {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data } = await supabase.from('profiles').select('display_name, avatar_url').eq('id', user.id).maybeSingle();
      profile = data || null;
    }
  } catch {}
  return <WorkspaceClient user={{ id: user.id, email: user.email || '', displayName: profile?.display_name || '', avatarUrl: profile?.avatar_url || '' }} />;
}
