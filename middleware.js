import { NextResponse } from 'next/server';
import { decide, parseStoredSetting, renderMaintenanceHtml, isOwnerRequest } from './lib/maintenance-config.js';

let cache = { at: 0, value: null };

async function readSetting() {
  if (cache.value && Date.now() - cache.at < 5000) return cache.value;
  let value;
  try {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) {
      value = { mode: 'off' };
    } else {
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(['GET', 'meta:maintenance']),
        cache: 'no-store',
      });
      const json = await res.json();
      if (json?.error) throw new Error(String(json.error));
      value = parseStoredSetting(json?.result ? String(json.result) : '');
    }
  } catch (e) {
    console.error('[maintenance] guard read failed; site stays open:', e?.message || e);
    value = { mode: 'off' };
  }
  cache = { at: Date.now(), value };
  return value;
}

export async function middleware(request) {
  const pathname = request.nextUrl.pathname;
  const setting = await readSetting();
  const owner = await isOwnerRequest(request);
  const decision = decide({ pathname, setting, isOwner: owner, now: Date.now() });
  if (!decision) return NextResponse.next();

  const headers = {
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
    'X-Robots-Tag': 'noindex, nofollow',
  };
  if (decision.retryAfter !== null && decision.retryAfter !== undefined) {
    headers['Retry-After'] = String(decision.retryAfter);
  }
  if (decision.isApi) {
    return NextResponse.json(
      { ok: false, maintenance: true, message: decision.message, endsAt: decision.endsAt },
      { status: 503, headers },
    );
  }
  return new NextResponse(renderMaintenanceHtml(setting), { status: 503, headers });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|logo-mark.png|logo.png|robots.txt).*)'],
};
