import { NextResponse } from 'next/server';
import { updateSession } from './lib/supabase/middleware';
import { safeNextPath } from './lib/supabase/redirect';

const AUTH_PAGES = new Set(['/login', '/signup', '/confirm']);
const PROTECTED_API = [
  '/api/chat',
  '/api/image',
  '/api/transcribe',
  '/api/log',
  '/api/feedback',
  '/api/share',
  '/api/plugins',
  '/api/skills',
  '/api/design-systems',
  '/api/connections',
  '/api/integrations/github',
  '/api/chats',
  '/api/projects',
  '/api/account',
  '/api/profile',
];

function isProtectedApi(pathname) {
  return PROTECTED_API.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
}

function redirectWithCookies(request, location, response) {
  const next = NextResponse.redirect(new URL(location, request.url));
  if (response?.cookies) {
    for (const cookie of response.cookies.getAll()) {
      const { name, value, ...options } = cookie;
      next.cookies.set(name, value, options);
    }
  }
  return next;
}

export async function middleware(request) {
  const { pathname, search } = request.nextUrl;
  const isApp = pathname === '/app' || pathname.startsWith('/app/');
  const isApi = isProtectedApi(pathname);
  const isAuthPage = AUTH_PAGES.has(pathname);
  const { response, user, configured } = await updateSession(request);

  if (isApp) {
    if (!configured) return redirectWithCookies(request, '/login?error=unavailable', response);
    if (!user) return redirectWithCookies(request, `/signup?next=${encodeURIComponent(pathname + search)}`, response);
  }

  if (isApi) {
    if (!configured) return NextResponse.json({ error: 'auth_unavailable' }, { status: 503 });
    if (!user) return NextResponse.json({ error: 'auth_required' }, { status: 401 });
  }

  if (isAuthPage && user) {
    const next = safeNextPath(request.nextUrl.searchParams.get('next'));
    return redirectWithCookies(request, next, response);
  }

  return response;
}

export const config = {
  runtime: 'nodejs',
  matcher: [
    '/app/:path*',
    '/login',
    '/signup',
    '/confirm',
    '/reset',
    '/api/chat/:path*',
    '/api/image/:path*',
    '/api/transcribe/:path*',
    '/api/log/:path*',
    '/api/feedback/:path*',
    '/api/share/:path*',
    '/api/plugins/:path*',
    '/api/skills/:path*',
    '/api/design-systems/:path*',
    '/api/connections/:path*',
    '/api/integrations/github/:path*',
    '/api/chats/:path*',
    '/api/projects/:path*',
    '/api/account/:path*',
    '/api/profile/:path*',
  ],
};
