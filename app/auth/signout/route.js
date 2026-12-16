import { NextResponse } from 'next/server';
import { createSupabaseRouteClient } from '../../../lib/supabase/server';

export const dynamic = 'force-dynamic';

const AUTH_COOKIE = /^sb-.*-auth-token(\.\d+)?$/;

export async function POST(request) {
  const route = createSupabaseRouteClient(request);
  if (route) {
    try {
      const { error } = await route.supabase.auth.signOut();
      if (error) await route.supabase.auth.signOut({ scope: 'local' });
    } catch {
      // The remote sign-out failed. Clear the local session below instead.
      try {
        await route.supabase.auth.signOut({ scope: 'local' });
      } catch {
        // The cookie fallback below still ends the local session.
      }
    }
  }
  const response = NextResponse.redirect(new URL('/login?logged_out=1', request.url), 303);
  if (route) route.apply(response);
  // Remove any auth cookies that the Supabase client did not clear.
  for (const { name } of request.cookies?.getAll?.() || []) {
    if (AUTH_COOKIE.test(name)) response.cookies.set(name, '', { maxAge: 0, path: '/' });
  }
  return response;
}
