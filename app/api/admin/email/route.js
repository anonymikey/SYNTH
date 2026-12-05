import { isAdmin } from '../../../../lib/auth';
import { emailConfigured, fromAddress, updateFrom, contactInbox, sendBulk } from '../../../../lib/email';
import { listSubscribers } from '../../../../lib/subscribers';
import { announcementEmail, updateEmail } from '../../../../lib/email-templates';
import { updates, getUpdate } from '../../../dev-updates/data';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  if (!isAdmin()) return Response.json({ error: 'auth' }, { status: 401 });
  const subscribers = await listSubscribers();
  return Response.json({
    configured: emailConfigured(),
    from: fromAddress(),
    updateFrom: updateFrom(),
    inbox: contactInbox(),
    counts: {
      total: subscribers.length,
      updates: subscribers.filter((person) => person.topics?.includes('updates')).length,
      status: subscribers.filter((person) => person.topics?.includes('status')).length,
    },
    subscribers: subscribers.slice(0, 300).map((person) => ({ email: person.email, topics: person.topics, createdAt: person.createdAt, source: person.source })),
    updates: updates.map(({ slug, title, date }) => ({ slug, title, date })),
  });
}

export async function POST(req) {
  if (!isAdmin()) return Response.json({ error: 'auth' }, { status: 401 });
  if (!emailConfigured()) return Response.json({ error: 'Add RESEND_API_KEY and RESEND_FROM before sending email.' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const action = body.action;
  const subscribers = await listSubscribers();

  if (action === 'send-update') {
    const update = getUpdate(String(body.slug || ''));
    if (!update) return Response.json({ error: 'Choose an update to send.' }, { status: 400 });
    const people = subscribers.filter((person) => person.topics?.includes('updates'));
    if (!people.length) return Response.json({ ok: true, sent: 0, failed: 0, total: 0 });
    const result = await sendBulk({ recipients: people, build: (person) => updateEmail(update, { token: person.token }), limit: 300, from: updateFrom() });
    return Response.json({ ok: result.ok, sent: result.sent, failed: result.failed, total: result.total, ...(result.error ? { error: result.error } : {}) });
  }

  if (action === 'send') {
    const subject = String(body.subject || '').trim().slice(0, 160);
    const message = String(body.message || '').trim().slice(0, 8000);
    if (subject.length < 3) return Response.json({ error: 'Add a subject.' }, { status: 400 });
    if (message.length < 10) return Response.json({ error: 'Write a message before sending.' }, { status: 400 });
    if (!subscribers.length) return Response.json({ ok: true, sent: 0, failed: 0, total: 0 });
    const result = await sendBulk({ recipients: subscribers, build: (person) => announcementEmail({ subject, message, token: person.token }), limit: 300 });
    return Response.json({ ok: result.ok, sent: result.sent, failed: result.failed, total: result.total, ...(result.error ? { error: result.error } : {}) });
  }

  return Response.json({ error: 'Unknown action.' }, { status: 400 });
}
