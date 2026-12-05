import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SYNTH_SITE_URL = 'https://synth.anonymiketech.space';
const { statusEmail, updateEmail, announcementEmail, contactEmail } = await import('../lib/email-templates.js');
const { siteUrl, fromAddress, emailConfigured, DEFAULT_FROM, DEFAULT_SITE_ORIGIN } = await import('../lib/email.js');

const SITE = 'https://synth.anonymiketech.space';

test('site links use the public site origin and senders default to the mail subdomain', () => {
  assert.equal(siteUrl(), SITE);
  assert.equal(DEFAULT_SITE_ORIGIN, SITE);
  assert.equal(fromAddress(), DEFAULT_FROM);
  assert.match(DEFAULT_FROM, /@mail\.synth\.anonymiketech\.space>$/);
  assert.equal(emailConfigured(), false, 'no key configured in tests');
  process.env.RESEND_API_KEY = 'test-key';
  assert.equal(emailConfigured(), true);
  delete process.env.RESEND_API_KEY;
});

test('outage and resolution templates carry the right subject, link and unsubscribe token', () => {
  const outage = statusEmail({ state: 'outage', previous: 'operational', services: [{ label: 'SYNTHCODE', state: 'outage' }], token: 'tok123' });
  assert.equal(outage.subject, 'SYNTH status: outage');
  assert.match(outage.html, /SYNTH is reporting an outage/);
  assert.match(outage.html, new RegExp(`${SITE}/status`));
  assert.match(outage.html, new RegExp(`${SITE}/unsubscribe\\?token=tok123`));
  assert.match(outage.html, /Previous observed state: <strong>operational<\/strong>/);
  assert.match(outage.text, /SYNTHCODE: outage/);
  assert.match(outage.text, /Unsubscribe: https:\/\/synth\.anonymiketech\.space\/unsubscribe\?token=tok123/);

  const resolved = statusEmail({ state: 'operational', previous: 'outage', services: [], token: 'tok123' });
  assert.equal(resolved.subject, 'SYNTH status: resolved');
  assert.match(resolved.html, /SYNTH is back to normal/);

  const degraded = statusEmail({ state: 'degraded', services: [], token: 'tok123' });
  assert.equal(degraded.subject, 'SYNTH status: degraded performance');
});

test('status templates escape service labels and explain the observed-data basis', () => {
  const mail = statusEmail({ state: 'degraded', services: [{ label: '<script>alert(1)</script>', state: 'degraded' }], token: 'tok' });
  assert.equal(mail.html.includes('<script>'), false, 'subscriber-facing HTML must be escaped');
  assert.match(mail.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(mail.html, /not synthetic probes/);
});

test('a Dev update email links to its own page and covers the summary', () => {
  const update = {
    slug: 'faster-routing',
    title: 'Faster routing',
    date: '2026-11-02',
    summary: 'Fallbacks now start sooner.',
    content: ['Shorter timeouts.', 'Better logs.'],
  };
  const mail = updateEmail(update, { token: 'tok' });
  assert.equal(mail.subject, 'Faster routing · SYNTH Dev updates');
  assert.match(mail.html, new RegExp(`${SITE}/dev-updates/faster-routing`));
  assert.match(mail.html, /Fallbacks now start sooner\./);
  assert.match(mail.html, /Published 2026-11-02/);
  assert.match(mail.text, /Shorter timeouts\./);
  assert.match(mail.html, /unsubscribe\?token=tok/);

  const overridden = updateEmail(update, { token: 'tok', origin: 'https://staging.example.com' });
  assert.match(overridden.html, /https:\/\/staging\.example\.com\/dev-updates\/faster-routing/);
});

test('an admin announcement keeps paragraphs and escapes subscriber-supplied symbols', () => {
  const mail = announcementEmail({ subject: 'Planned maintenance', message: 'First line\nwrapped.\n\nSecond <b>paragraph</b>.', token: 'tok' });
  assert.equal(mail.subject, 'Planned maintenance');
  assert.equal((mail.html.match(/<p style="margin:0 0 16px/g) || []).length, 2, 'a blank line starts a new paragraph');
  assert.match(mail.html, /First line<br>wrapped\./);
  assert.match(mail.html, /Second &lt;b&gt;paragraph&lt;\/b&gt;\./);
  assert.match(mail.html, new RegExp(`${SITE}/unsubscribe\\?token=tok`));
});

test('contact mail is internal: it names the sender and carries no unsubscribe link', () => {
  const mail = contactEmail({ name: 'Ana <Anon>', email: 'ana@example.com', subject: 'Billing', message: 'Line one\nline two' });
  assert.equal(mail.subject, '[SYNTH contact] Billing');
  assert.match(mail.html, /ana@example\.com/);
  assert.match(mail.html, /Ana &lt;Anon&gt;/);
  assert.match(mail.html, /Line one<br>line two/);
  assert.equal(mail.html.includes('unsubscribe'), false);
  assert.match(mail.text, /From: Ana <Anon> <ana@example\.com>/);
});
