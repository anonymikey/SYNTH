import { getMeta, setMeta } from '../../../../lib/db';
import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
import { emailConfigured, updateFrom, sendBulk } from '../../../../lib/email';
import { listSubscribers } from '../../../../lib/subscribers';
import { updateEmail } from '../../../../lib/email-templates';
import { updates } from '../../../dev-updates/data';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const RECIPIENT_LIMIT = 300;
const RECORDED_LIMIT = 60;

// Sends the newest published Dev update to its subscribers, once, and remembers what it mailed.
// The first run treats the archive as history and mails only the newest entry, so turning the
// schedule on never re-sends old updates. A failed send is not recorded, so the next run retries.
export async function GET(req) {
  const __maint = await maintenanceApiBlock('/api/cron/updates', req ?? null);
  if (__maint) return __maint;
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return new Response('Unauthorized', { status: 401 });
  if (!emailConfigured()) return Response.json({ skipped: 'email_not_configured' });

  const ordered = [...updates].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const newest = ordered[ordered.length - 1];
  if (!newest) return Response.json({ ok: true, mailed: null, reason: 'no_updates' });

  const record = await getMeta('updatesSent');
  const recorded = Array.isArray(record?.slugs) ? record.slugs.filter((slug) => typeof slug === 'string') : null;
  const firstRun = recorded === null;
  const pending = firstRun ? [newest] : ordered.filter((update) => !recorded.includes(update.slug));
  if (!pending.length) return Response.json({ ok: true, mailed: null, reason: 'up_to_date' });

  const target = pending[pending.length - 1];
  const people = await listSubscribers({ topic: 'updates' });
  const result = people.length
    ? await sendBulk({ recipients: people, build: (person) => updateEmail(target, { token: person.token }), limit: RECIPIENT_LIMIT, from: updateFrom() })
    : { ok: true, sent: 0, failed: 0, total: 0 };

  if (result.ok) {
    const slugs = [...new Set([...(recorded || []), ...(firstRun ? ordered.map((update) => update.slug) : pending.map((update) => update.slug))])].slice(-RECORDED_LIMIT);
    await setMeta('updatesSent', { slugs, lastMailed: target.slug, mailedAt: Date.now() });
  }
  return Response.json({
    ok: result.ok,
    mailed: target.slug,
    sent: result.sent,
    failed: result.failed,
    total: result.total,
    ...(result.error ? { error: result.error } : {}),
  });
}
