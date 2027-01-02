import { isAdmin } from '../../../../lib/auth.js';
import { emailConfigured, fromAddress, updateFrom, contactInbox, sendBulk, sendEmail } from '../../../../lib/email';
import { listSubscribers, listAccountEmailStatuses, validEmail, subscribeAccount } from '../../../../lib/subscribers';
import { listProfiles } from '../../../../lib/idle-accounts.js';
import { pushCapped, listJSON } from '../../../../lib/db';
import { announcementEmail, contactEmail, statusEmail, updateEmail } from '../../../../lib/email-templates';
import { updates, getUpdate } from '../../../dev-updates/data';

// A test send uses fixed sample content and one typed address, so it can never mail the subscriber list.
const SAMPLE_STATUS = {
  state: 'outage',
  previous: 'operational',
  services: [{ label: 'SYNTHCODE', state: 'outage' }, { label: 'SYNTH Image Master', state: 'degraded' }],
};
const SAMPLE_ANNOUNCEMENT = {
  subject: 'Sample announcement from SYNTH',
  message: 'This is a sample of the branded SYNTH announcement template, sent from the same sender as a real one.\n\nUse it to check the palette, gradient, panels and motion in your inbox. Nothing was sent to your subscribers.',
};
const SAMPLE_CONTACT = {
  name: 'Sample sender',
  subject: 'Sample contact message',
  message: 'This is a sample of the contact-form notification.\nReal messages are delivered to the configured contact inbox.',
};

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request) {
  if (!(await isAdmin(request))) return Response.json({ error: 'auth' }, { status: 401 });
  const subscribers = await listSubscribers();
  const accounts = await listAccountEmailStatuses();
  return Response.json({
    configured: emailConfigured(),
    from: fromAddress(),
    updateFrom: updateFrom(),
    inbox: contactInbox(),
    counts: {
      total: subscribers.length,
      updates: subscribers.filter((person) => person.topics?.includes('updates')).length,
      status: subscribers.filter((person) => person.topics?.includes('status')).length,
      off: accounts.filter((person) => person.state === 'off').length,
      unsubscribed: accounts.filter((person) => person.state === 'unsubscribed').length,
    },
    subscribers: subscribers.slice(0, 300).map((person) => ({ email: person.email, topics: person.topics, createdAt: person.createdAt, source: person.source })),
    accounts: accounts.slice(0, 500),
    updates: updates.map(({ slug, title, date }) => ({ slug, title, date })),
    logs: await listJSON('email:log', 50).catch(() => []),
  });
}

export async function POST(req) {
  if (!(await isAdmin(req))) return Response.json({ error: 'auth' }, { status: 401 });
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
    await pushCapped('email:log', { action: 'send-update', slug: update.slug, sent: result.sent, failed: result.failed, total: result.total, error: result.error || null, attempts: result.attempts || null, at: Date.now() }).catch(() => {});
    return Response.json({ ok: result.ok, sent: result.sent, failed: result.failed, total: result.total, ...(result.error ? { error: result.error } : {}) });
  }

  if (action === 'sync-accounts') {
    const profiles = await listProfiles();
    const result = { added: 0, updated: 0, skipped: 0, unsubscribed: 0, failed: 0 };
    for (const profile of profiles) {
      const outcome = await subscribeAccount(profile?.email);
      if (!outcome.ok) result.failed++;
      else if (outcome.skipped === 'unsubscribed') result.unsubscribed++;
      else if (outcome.created) result.added++;
      else if (outcome.changed) result.updated++;
      else result.skipped++;
    }
    await pushCapped('email:log', { action: 'sync-accounts', ...result, total: profiles.length, error: null, at: Date.now() }).catch(() => {});
    return Response.json({ ok: result.failed === 0, ...result, total: profiles.length });
  }

  if (action === 'test') {
    const to = String(body.to || '').trim().toLowerCase();
    if (!validEmail(to)) return Response.json({ error: 'Enter a valid email address.' }, { status: 400 });
    const sample = updates[0];
    if (!sample) return Response.json({ error: 'No published update to sample.' }, { status: 400 });
    const token = subscribers.find((person) => person.email === to)?.token;
    const messages = [
      ['Status notice', fromAddress(), statusEmail({ ...SAMPLE_STATUS, token })],
      ['Dev update', updateFrom(), updateEmail(sample, { token })],
      ['Announcement', fromAddress(), announcementEmail({ ...SAMPLE_ANNOUNCEMENT, token })],
      ['Contact copy', fromAddress(), contactEmail({ ...SAMPLE_CONTACT, email: to })],
    ];
    const failures = [];
    let sent = 0;
    for (const [template, from, mail] of messages) {
      const result = await sendEmail({ to, subject: mail.subject, html: mail.html, text: mail.text, from });
      if (result.ok) sent++;
      else failures.push(`${template}: ${result.error}`);
    }
    await pushCapped('email:log', { action: 'test', to, sent, failed: failures.length, total: messages.length, error: failures[0] || null, at: Date.now() }).catch(() => {});
    return Response.json({
      ok: failures.length === 0,
      sent,
      failed: failures.length,
      total: messages.length,
      to,
      from: fromAddress(),
      updateFrom: updateFrom(),
      ...(failures.length ? { error: failures[0] } : {}),
    });
  }

  if (action === 'send') {
    const subject = String(body.subject || '').trim().slice(0, 160);
    const message = String(body.message || '').trim().slice(0, 8000);
    if (subject.length < 3) return Response.json({ error: 'Add a subject.' }, { status: 400 });
    if (message.length < 10) return Response.json({ error: 'Write a message before sending.' }, { status: 400 });
    if (!subscribers.length) return Response.json({ ok: true, sent: 0, failed: 0, total: 0 });
    const result = await sendBulk({ recipients: subscribers, build: (person) => announcementEmail({ subject, message, token: person.token }), limit: 300 });
    await pushCapped('email:log', { action: 'send', subject, sent: result.sent, failed: result.failed, total: result.total, error: result.error || null, attempts: result.attempts || null, at: Date.now() }).catch(() => {});
    return Response.json({ ok: result.ok, sent: result.sent, failed: result.failed, total: result.total, ...(result.error ? { error: result.error } : {}) });
  }

  return Response.json({ error: 'Unknown action.' }, { status: 400 });
}
