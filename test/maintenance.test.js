import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import crypto from 'node:crypto';
import {
  ALLOW_PREFIXES, decide, isActiveAt, stateAt, validateSave, normalizeSetting,
  publicPayload, parseStoredSetting, escapeHtml, renderMaintenanceHtml,
  isOwnerRequest, upcomingStart,
} from '../lib/maintenance-config.js';

const adminRoute = readFileSync(new URL('../app/api/admin/maintenance/route.js', import.meta.url), 'utf8');
const statusRoute = readFileSync(new URL('../app/api/maintenance/status/route.js', import.meta.url), 'utf8');
const guardLib = readFileSync(new URL('../lib/maintenance.js', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../app/layout.js', import.meta.url), 'utf8');
const chatRoute = readFileSync(new URL('../app/api/chat/route.js', import.meta.url), 'utf8');
const loginRoute = readFileSync(new URL('../app/api/admin/login/route.js', import.meta.url), 'utf8');

const on = { mode: 'on', title: 'Down', message: 'Back soon', endsAt: null };

test('guard: ON blocks pages and APIs, allow-list and owner pass', () => {
  const page = decide({ pathname: '/', setting: on });
  assert.equal(page.status, 503);
  assert.equal(page.isApi, false);
  const api = decide({ pathname: '/api/chat', setting: on });
  assert.equal(api.status, 503);
  assert.equal(api.isApi, true);
  for (const p of ['/api/admin/login', '/api/admin/maintenance', '/api/maintenance/status', '/api/maintenance/warning', '/api/status', '/api/health', '/api/connections/callback', '/api/integrations/github/callback', '/_next/static/x.js', '/favicon.ico', '/logo-mark.png', '/maintenance']) {
    assert.equal(decide({ pathname: p, setting: on }), null, p);
  }
  assert.equal(decide({ pathname: '/', setting: on, isOwner: true }), null);
  assert.ok(decide({ pathname: '/', setting: on, isOwner: false }));
  assert.equal(decide({ pathname: '/api/administrator', setting: on })?.isApi, true, 'segment-whole: /api/admin must not allow /api/administrator');
});

test('guard: force-off wins and store failure stays open', () => {
  assert.equal(decide({ pathname: '/', setting: on, env: { MAINTENANCE_FORCE_OFF: '1' } }), null);
  assert.equal(isActiveAt(on, Date.now(), { MAINTENANCE_FORCE_OFF: '1' }), false);
  assert.equal(parseStoredSetting('not json').mode, 'off');
  assert.equal(parseStoredSetting('').mode, 'off');
  assert.equal(isActiveAt(parseStoredSetting('garbage')), false);
});

test('guard: Retry-After is seconds until end when known, null otherwise', () => {
  const ends = new Date(Date.now() + 90_000).toISOString();
  const d = decide({ pathname: '/', setting: { mode: 'on', endsAt: ends } });
  assert.ok(d.retryAfter >= 89 && d.retryAfter <= 90);
  assert.equal(decide({ pathname: '/', setting: on }).retryAfter, null);
});

test('schedule: before open, during blocked, after open; state labels', () => {
  const now = Date.parse('2026-06-01T12:00:00.000Z');
  const s = { mode: 'scheduled', startsAt: '2026-06-01T13:00:00.000Z', endsAt: '2026-06-01T15:00:00.000Z' };
  assert.equal(isActiveAt(s, now), false); // before
  assert.equal(stateAt(s, now), 'scheduled');
  assert.equal(isActiveAt(s, now + 90 * 60_000), true); // during
  assert.equal(stateAt(s, now + 90 * 60_000), 'active');
  assert.equal(isActiveAt(s, now + 10 * 3600_000), false); // after
  assert.equal(stateAt(s, now + 10 * 3600_000), 'ended');
  assert.equal(stateAt({ mode: 'off' }, now), 'inactive');
  assert.equal(stateAt({ mode: 'on' }, now), 'active');
});

test('schedule: invalid ranges and >7 days rejected; stored as UTC', () => {
  assert.equal(validateSave({ mode: 'scheduled', title: 'T', message: 'M', startsAt: '2026-06-01T14:00:00Z', endsAt: '2026-06-01T13:00:00Z' }).ok, false);
  assert.equal(validateSave({ mode: 'scheduled', title: 'T', message: 'M', startsAt: '2026-06-01T00:00:00Z', endsAt: '2026-06-09T00:00:00Z' }).ok, false);
  assert.equal(validateSave({ mode: 'scheduled', title: 'T', message: 'M' }).ok, false);
  const ok = validateSave({ mode: 'scheduled', title: 'T', message: 'M', startsAt: '2026-06-01T15:00:00+02:00', endsAt: '2026-06-01T17:00:00+02:00' });
  assert.equal(ok.ok, true);
  assert.equal(ok.setting.startsAt, '2026-06-01T13:00:00.000Z');
  assert.match(ok.setting.endsAt, /Z$/);
});

test('message: limits enforced, HTML escaped, payload has exactly six fields', () => {
  assert.equal(validateSave({ mode: 'on', title: 'x'.repeat(81), message: 'M' }).ok, false);
  assert.equal(validateSave({ mode: 'on', title: 'T', message: 'x'.repeat(601) }).ok, false);
  assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  const p = publicPayload({ mode: 'on', title: '<b>x</b>', message: 'hi', endsAt: null, contact: 'secret@x' });
  assert.deepEqual(Object.keys(p).sort(), ['active', 'animation', 'endsAt', 'message', 'title', 'accent'].sort());
  assert.equal('contact' in p, false);
  const html = renderMaintenanceHtml({ mode: 'on', title: '<script>alert(1)</script>', message: '<img onerror=alert(1)>' });
  assert.doesNotMatch(html, /<script>alert/);
  assert.doesNotMatch(html, /<img onerror/);
  assert.match(html, /&lt;script&gt;/);
});

test('page: countdown, reduced motion, noindex, check-again, no external URLs', () => {
  const html = renderMaintenanceHtml({ mode: 'on', title: 'T', message: 'M', endsAt: new Date(Date.now() + 3600_000).toISOString(), showEndsAt: true });
  assert.match(html, /maint-countdown/);
  assert.match(html, /prefers-reduced-motion/);
  assert.match(html, /name="robots" content="noindex"/);
  assert.match(html, /Check again/);
  assert.match(html, /aria-live="polite"/);
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/, 'no external requests');
  const noEnd = renderMaintenanceHtml({ mode: 'on', title: 'T', message: 'M' });
  assert.match(noEnd, /We'll be back shortly/);
  assert.doesNotMatch(noEnd, /id="maint-countdown"/, 'no countdown element without an end time');
});

test('owner cookie: correct HMAC passes, forged fails, missing password fails closed', async () => {
  const prev = process.env.ADMIN_PASSWORD;
  process.env.ADMIN_PASSWORD = 'test-password-123';
  try {
    const token = crypto.createHmac('sha256', 'test-password-123').update('synthai-admin').digest('hex');
    const good = { headers: { get: (n) => (n === 'cookie' ? `synthai_admin=${token}` : null) } };
    const forged = { headers: { get: (n) => (n === 'cookie' ? `synthai_admin=${'0'.repeat(64)}` : null) } };
    assert.equal(await isOwnerRequest(good), true);
    assert.equal(await isOwnerRequest(forged), false);
    assert.equal(await isOwnerRequest({ headers: { get: () => null } }), false);
  } finally {
    if (prev === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = prev;
  }
  assert.equal(await isOwnerRequest({ headers: { get: () => 'synthai_admin=x' } }, {}), false);
});

test('admin route: owner-only, fail-closed without password, origin check, 409, audit without message', () => {
  assert.match(adminRoute, /isOwnerSession\(request\)/);
  assert.match(adminRoute, /adminConfigured\(\)/);
  assert.match(adminRoute, /hasSameOrigin/);
  assert.match(adminRoute, /status: 409/);
  assert.match(adminRoute, /MAX_BODY/);
  assert.match(adminRoute, /addEvent/);
  assert.doesNotMatch(adminRoute, /saved\.message|check\.setting\.message/, 'audit must not log message text');
  assert.match(statusRoute, /publicPayload/);
  assert.match(statusRoute, /no-store/);
  assert.match(guardLib, /maintenanceApiBlock/);
  assert.match(guardLib, /Response\.json/);
  assert.match(guardLib, /renderMaintenanceHtml/);
  assert.doesNotMatch(guardLib, /from '\.\/auth\.js'/);
  assert.match(layout, /isOwnerSession/);
  assert.match(layout, /activeMaintenanceForVisitor\(owner\)/);
  assert.match(layout, /renderMaintenanceHtml/);
  assert.match(chatRoute, /maintenanceApiBlock/);
  assert.match(loginRoute, /await cookies\(\)/, 'admin login must await cookies() on Next 15');
  assert.doesNotMatch(loginRoute, /cookies\(\)\.set/, 'sync cookies().set fails on Next 15');
});

test('upcomingStart: warns only within warnMinutes before start', () => {
  const start = Date.parse('2026-06-01T13:00:00.000Z');
  const s = { mode: 'scheduled', startsAt: '2026-06-01T13:00:00.000Z', endsAt: '2026-06-01T15:00:00.000Z', warnMinutes: 15 };
  assert.ok(upcomingStart(s, start - 10 * 60_000));
  assert.equal(upcomingStart(s, start - 20 * 60_000), null);
  assert.equal(upcomingStart(s, start + 1000), null);
  assert.equal(upcomingStart({ ...s, mode: 'on' }, start - 60_000), null);
});

test('allow-list is one small tested list', () => {
  assert.ok(ALLOW_PREFIXES.length <= 16);
  for (const must of ['/api/admin', '/api/maintenance/status', '/api/connections/callback', '/_next/']) {
    assert.ok(ALLOW_PREFIXES.includes(must), must);
  }
});
