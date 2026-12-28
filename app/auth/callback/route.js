import { NextResponse } from 'next/server';
import { createSupabaseRouteClient } from '../../../lib/supabase/server';
import { safeNextPath } from '../../../lib/supabase/redirect';

export const dynamic = 'force-dynamic';

function redirectTo(request, location) {
  return NextResponse.redirect(new URL(location, request.url));
}

export async function GET(request) {
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get('next'));
  const oauth = url.searchParams.get('method') === 'oauth';
  const failPath = `/login?error=${oauth ? 'social' : 'link'}&next=${encodeURIComponent(next)}`;
  const code = url.searchParams.get('code') || '';
  const tokenHash = url.searchParams.get('token_hash') || '';
  const type = url.searchParams.get('type') || '';
  const error = url.searchParams.get('error_description') || url.searchParams.get('error') || '';
  if (error) return redirectTo(request, failPath);

  const route = createSupabaseRouteClient(request);
  if (!route) return redirectTo(request, '/login?error=unavailable');

  let result;
  if (code) {
    result = await route.supabase.auth.exchangeCodeForSession(code);
  } else if (tokenHash && ['signup', 'email', 'recovery', 'invite', 'magiclink'].includes(type)) {
    result = await route.supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  } else {
    return redirectTo(request, failPath);
  }

  if (result?.error) return route.apply(redirectTo(request, failPath));
  try { await route.supabase.rpc('touch_profile', { p_mode: 'signin' }); } catch {}
  let target = next;
  if (type === 'recovery' && !next.startsWith('/reset')) {
    target = `/reset?step=password&next=${encodeURIComponent(next)}`;
  }
  return route.apply(redirectTo(request, target));
}
