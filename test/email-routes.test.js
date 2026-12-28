import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Route handlers pull in Next's request context (cookies, next/server), so these tests assert the
// source contract the deployment relies on, the same way the existing status and notification tests do.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const status = read('../app/api/status/route.js');
const cron = read('../app/api/cron/status/route.js');
const subscribeRoute = read('../app/api/subscribe/route.js');
const unsubscribeRoute = read('../app/api/unsubscribe/route.js');
const contactRoute = read('../app/api/contact/route.js');
const adminRoute = read('../app/api/admin/email/route.js');
const updatesCron = read('../app/api/cron/updates/route.js');
const notify = read('../lib/status-notify.js');

test('the public status route defers outage email until after the response', () => {
  assert.match(status, /import \{ after \} from 'next\/server'/);
  assert.match(status, /const snapshot = aggregateStatus\(entries\)/);
  assert.match(status, /after\(\(\) => maybeNotifyStatus\(snapshot\)/);
  assert.doesNotMatch(status, /await maybeNotifyStatus/, 'the request must not wait on email delivery');
  assert.doesNotMatch(status, /fetch\s*\(/, 'no provider calls belong in the public status route');
  assert.doesNotMatch(status, /process\.env/, 'the route must not read email or provider secrets');
  assert.match(status, /maxDuration = 60/, 'the deferred work needs its own time budget');
});

test('the cron route runs the same check synchronously and stays behind CRON_SECRET', () => {
  assert.ok(cron.indexOf('Unauthorized') < cron.indexOf('const entries'), 'auth is checked before anything is read');
  assert.match(cron, /Bearer \$\{process\.env\.CRON_SECRET\}/);
  assert.match(cron, /maybeNotifyStatus\(aggregateStatus\(entries\)\)/);
});

test('status notification logic is defensive and bounded', () => {
  assert.match(notify, /const COOLDOWN_SECONDS = 600/);
  assert.match(notify, /const RECIPIENT_LIMIT = 200/);
  assert.match(notify, /listSubscribers\(\{ topic: 'status' \}\)/);
  assert.match(notify, /claimTemp\('status:notify:lock'/);
  assert.match(notify, /STATES\.has\(state\)/);
  assert.match(notify, /catch \(error\) \{\s*return \{ error:/, 'email failures must never throw into a caller');
  assert.match(notify, /maybeNotifyStatus\(snapshot\)/, 'callers hand over a finished snapshot instead of re-aggregating');
  assert.doesNotMatch(notify, /from '\.\/status\.js'/, 'the status route already aggregated; do not do it twice');
});

test('the subscribe route validates input, rate-limits and never echoes secrets', () => {
  assert.match(subscribeRoute, /mediaRateLimit\(req, 'email-subscribe', 15\)/);
  assert.match(subscribeRoute, /status: 429/);
  assert.match(subscribeRoute, /TOPICS\.includes\(topic\)/);
  assert.match(subscribeRoute, /subscribe\(body\.email/);
  assert.match(subscribeRoute, /status: 400/);
  assert.match(subscribeRoute, /deliverable: emailConfigured\(\)/);
  assert.doesNotMatch(subscribeRoute, /token|RESEND|ADMIN_PASSWORD|process\.env/);
});

test('the unsubscribe route reports a bad link without leaking whether an address exists', () => {
  assert.match(unsubscribeRoute, /mediaRateLimit\(req, 'email-unsubscribe', 30\)/);
  assert.match(unsubscribeRoute, /unsubscribe\(body\.token\)/);
  assert.match(unsubscribeRoute, /unknown_token.*no longer valid/s);
  assert.match(unsubscribeRoute, /return Response\.json\(\{ ok: true \}\)/);
  assert.doesNotMatch(unsubscribeRoute, /result\.email|address:|\bemail\s*:/, 'the response must not confirm an address');
  assert.doesNotMatch(unsubscribeRoute, /process\.env/);
});

test('the contact form drops bots, requires a reply address and delivers to CONTACT_INBOX', () => {
  assert.match(contactRoute, /if \(body\.website\) return Response\.json\(\{ ok: true \}\)/);
  assert.match(contactRoute, /mediaRateLimit\(req, 'contact', 5\)/);
  assert.match(contactRoute, /message\.length < 10/);
  assert.match(contactRoute, /if \(!emailConfigured\(\)\)/);
  assert.match(contactRoute, /sendEmail\(\{ to: contactInbox\(\), replyTo: email/);
  assert.match(contactRoute, /status: 502/);
  assert.doesNotMatch(contactRoute, /console\.|process\.env/, 'contact details must not be logged or exposed');
});

test('the admin email route is authenticated before it reads a body or sends anything', () => {
  for (const action of ['GET', 'POST']) {
    const start = adminRoute.indexOf(`export async function ${action}`);
    assert.ok(start > -1, `${action} handler is missing`);
    const body = adminRoute.slice(start, start + 900);
    assert.match(body, /if \(!\(await isAdmin\((?:request|req)?\)\)\) return Response\.json\(\{ error: 'auth' \}, \{ status: 401 \}\)/);
  }
  assert.ok(adminRoute.indexOf('if (!(await isAdmin(', adminRoute.indexOf('export async function POST')) < adminRoute.indexOf('await req.json()'));
  assert.match(adminRoute, /emailConfigured\(\).*503/s);
  assert.match(adminRoute, /send-update/);
  assert.match(adminRoute, /updateEmail\(update, \{ token: person\.token \}\)/);
  assert.match(adminRoute, /announcementEmail\(\{ subject, message, token: person\.token \}\)/);
  assert.match(adminRoute, /limit: 300/);
  assert.match(adminRoute, /from: updateFrom\(\)/, 'Dev update mail goes out under the Mike sender');
  assert.doesNotMatch(adminRoute, /subscribers\.map\(\(person\) => person\.email\)[\s\S]{0,40}sendBulk/, 'recipients are mailed one at a time');
});

test('the admin test send mails one sample of each template to the typed address from the real senders', () => {
  const start = adminRoute.indexOf("action === 'test'");
  assert.ok(start > -1, 'the test action is missing');
  const block = adminRoute.slice(start, adminRoute.indexOf("action === 'send'"));
  assert.match(block, /validEmail\(to\)/);
  assert.match(block, /statusEmail\(\{ \.\.\.SAMPLE_STATUS, token \}\)/);
  assert.match(block, /\['Dev update', updateFrom\(\), updateEmail\(sample, \{ token \}\)\]/, 'the Dev update sample uses the Mike sender');
  assert.match(block, /\['Status notice', fromAddress\(\)/);
  assert.match(block, /\['Announcement', fromAddress\(\)/);
  assert.match(block, /\['Contact copy', fromAddress\(\)/);
  assert.match(block, /sendEmail\(\{ to, subject: mail\.subject/);
  assert.doesNotMatch(block, /sendBulk|listSubscribers|subscribers\.map/, 'a test send can only reach the typed address');
});

test('the Dev update cron mails once, stays behind CRON_SECRET and never re-sends the archive', () => {
  assert.ok(updatesCron.indexOf('Unauthorized') < updatesCron.indexOf('const ordered'), 'auth is checked before anything is read');
  assert.match(updatesCron, /Bearer \$\{process\.env\.CRON_SECRET\}/);
  assert.match(updatesCron, /firstRun \? \[newest\]/, 'the first run baselines the archive');
  assert.match(updatesCron, /from: updateFrom\(\)/);
  assert.match(updatesCron, /if \(result\.ok\)/, 'a failed send must not be recorded, so it retries');
  assert.match(updatesCron, /getMeta\('updatesSent'\)/);
  assert.match(updatesCron, /limit: RECIPIENT_LIMIT/);
  assert.match(updatesCron, /listSubscribers\(\{ topic: 'updates' \}\)/);
});
