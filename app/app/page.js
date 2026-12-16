import { redirect } from 'next/navigation';
import WorkspaceClient from './WorkspaceClient';
import { getCurrentUser } from '../../lib/supabase/server';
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
  return <WorkspaceClient user={{ id: user.id, email: user.email || '' }} />;
}
