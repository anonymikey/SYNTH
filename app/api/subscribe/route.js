import { subscribe, TOPICS } from '../../../lib/subscribers';
import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { emailConfigured } from '../../../lib/email';
import { mediaRateLimit } from '../../../lib/media-limit';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const __maint = await maintenanceApiBlock('/api/subscribe', req ?? null);
  if (__maint) return __maint;
  try {
    const limit = await mediaRateLimit(req, 'email-subscribe', 15);
    if (!limit.allowed) return Response.json({ ok: false, error: 'Too many subscription attempts. Try again later.' }, { status: 429, headers: { 'Retry-After': '3600' } });
    const body = await req.json().catch(() => ({}));
    const topics = Array.isArray(body.topics) ? body.topics.filter((topic) => TOPICS.includes(topic)) : [];
    const source = body.source === 'status' ? 'status' : body.source === 'dev-updates' ? 'dev-updates' : 'site';
    const result = await subscribe(body.email, { topics, source });
    if (!result.ok) return Response.json({ ok: false, error: 'Enter a valid email address.' }, { status: 400 });
    return Response.json({ ok: true, created: result.created, topics: result.topics, deliverable: emailConfigured() });
  } catch {
    return Response.json({ ok: false, error: 'Subscription could not be saved.' }, { status: 500 });
  }
}
