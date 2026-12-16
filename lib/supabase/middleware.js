import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { supabaseConfig } from './config';

export async function updateSession(request) {
  const config = supabaseConfig();
  if (!config) return { response: NextResponse.next({ request }), user: null, configured: false };

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  let user = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error) user = data?.user || null;
  } catch {
    user = null;
  }
  return { response, user, configured: true };
}
