import { emailConfigured, sendEmail, contactInbox } from '../../../lib/email';
import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { contactEmail } from '../../../lib/email-templates';
import { mediaRateLimit } from '../../../lib/media-limit';

export const dynamic = 'force-dynamic';

const clean = (value, max) => String(value || '').replace(/\r\n/g, '\n').trim().slice(0, max);

export async function POST(req) {
  const __maint = await maintenanceApiBlock('/api/contact', req ?? null);
  if (__maint) return __maint;
  try {
    const limit = await mediaRateLimit(req, 'contact', 5);
    if (!limit.allowed) return Response.json({ ok: false, error: 'Too many messages. Try again in an hour.' }, { status: 429, headers: { 'Retry-After': '3600' } });
    const body = await req.json().catch(() => ({}));
    if (body.website) return Response.json({ ok: true }); // honeypot: silently accept and drop
    const name = clean(body.name, 80);
    const email = clean(body.email, 254);
    const subject = clean(body.subject, 140) || 'Message from the SYNTH site';
    const message = clean(body.message, 4000);
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return Response.json({ ok: false, error: 'Enter a valid email address so we can reply.' }, { status: 400 });
    if (message.length < 10) return Response.json({ ok: false, error: 'Tell us a little more (at least 10 characters).' }, { status: 400 });
    if (!emailConfigured()) return Response.json({ ok: false, error: 'Email is not configured on this deployment yet.' }, { status: 503 });
    const mail = contactEmail({ name: name || 'SYNTH visitor', email, subject, message });
    const result = await sendEmail({ to: contactInbox(), replyTo: email, subject: mail.subject, html: mail.html, text: mail.text });
    if (!result.ok) return Response.json({ ok: false, error: 'The message could not be delivered. Try again later.' }, { status: 502 });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, error: 'The message could not be sent.' }, { status: 500 });
  }
}
