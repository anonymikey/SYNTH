import { unsubscribe } from '../../../lib/subscribers';
import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { mediaRateLimit } from '../../../lib/media-limit';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const __maint = await maintenanceApiBlock('/api/unsubscribe', req ?? null);
  if (__maint) return __maint;
  try {
    const limit = await mediaRateLimit(req, 'email-unsubscribe', 30);
    if (!limit.allowed) return Response.json({ ok: false, error: 'Too many attempts. Try again later.' }, { status: 429, headers: { 'Retry-After': '3600' } });
    const body = await req.json().catch(() => ({}));
    const result = await unsubscribe(body.token);
    if (!result.ok) return Response.json({ ok: false, error: result.error === 'unknown_token' ? 'This unsubscribe link is no longer valid.' : 'This unsubscribe link is not valid.' }, { status: 400 });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, error: 'Unsubscribe failed. Try again later.' }, { status: 500 });
  }
}
