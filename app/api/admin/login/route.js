import crypto from 'crypto';
import { cookies } from 'next/headers';
import { adminToken } from '../../../../lib/auth';
import { mediaRateLimit } from '../../../../lib/media-limit';
import { hincrExpiring, getTemp, putTemp } from '../../../../lib/db';

const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
const FAIL_LIMIT = 5;
const LOCKOUT_SECONDS = 15 * 60;

function clientIp(request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')?.trim()
    || 'unknown';
}

function ipHash(ip) {
  return crypto.createHash('sha256').update(String(ip)).digest('hex').slice(0, 32);
}

export async function POST(req) {
  const { password } = await req.json().catch(() => ({}));
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return Response.json({ error: 'ADMIN_PASSWORD is not set on the server.' }, { status: 500 });

  const ip = clientIp(req);
  const hash = ipHash(ip);
  const lockKey = `admin-login:lock:${hash}`;
  const failKey = `admin-login:fail:${hash}`;

  // Rate limit per IP.
  const rate = await mediaRateLimit(req, 'admin-login', 20).catch(() => ({ allowed: true }));
  if (!rate.allowed) {
    return Response.json({ error: 'Too many attempts. Try again later.' }, { status: 429, headers: { 'Retry-After': '3600' } });
  }

  // Lockout after repeated failures.
  const locked = await getTemp(lockKey).catch(() => null);
  if (locked) {
    return Response.json({ error: 'Too many failed attempts. Try again later.' }, { status: 423, headers: { 'Retry-After': String(LOCKOUT_SECONDS) } });
  }

  if (!crypto.timingSafeEqual(h(password), h(pw))) {
    const fails = await hincrExpiring(failKey, 'count', 1, LOCKOUT_SECONDS).catch(() => 1);
    if (Number(fails) >= FAIL_LIMIT) {
      await putTemp(lockKey, true, LOCKOUT_SECONDS).catch(() => {});
    }
    await new Promise((r) => setTimeout(r, 800));
    return Response.json({ error: 'Wrong password.' }, { status: 401 });
  }

  // Success: clear failure counters.
  await putTemp(failKey, 0, 1).catch(() => {});
  const cookieStore = await cookies();
  cookieStore.set('synthai_admin', adminToken(), { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 604800 });
  return Response.json({ ok: true });
}