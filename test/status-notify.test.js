import test from 'node:test';
import assert from 'node:assert/strict';

// Keep storage in the process-local fallback so these tests never touch a real Redis.
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
process.env.EMAIL_UNSUBSCRIBE_SECRET = 'status-notify-secret';
process.env.SYNTH_SITE_URL = 'https://synth.anonymiketech.space';

const { maybeNotifyStatus } = await import('../lib/status-notify.js');
const { subscribe, listSubscribers, unsubscribe } = await import('../lib/subscribers.js');
const { delTemp, getTemp, getMeta } = await import('../lib/db.js');
const { DEFAULT_FROM } = await import('../lib/email.js');

const snapshotFor = (state) => ({
  overall: { state },
  services: [{ label: 'SYNTHCODE', state }],
});
const unsubAllStatus = async () => {
  for (const person of await listSubscribers({ topic: 'status' })) await unsubscribe(person.token);
};
const reset = async () => {
  await delTemp('meta:statusState');
  await delTemp('meta:statusNotified');
  await delTemp('status:notify:lock');
};

test('nothing is detected or sent while email is not configured', async () => {
  delete process.env.RESEND_API_KEY;
  await reset();
  assert.deepEqual(await maybeNotifyStatus(snapshotFor('outage')), { skipped: 'email_not_configured' });
  assert.equal(await getMeta('statusState'), null, 'state is only tracked once email can actually be sent');
});

test('the first observation is a baseline, a later change emails each status subscriber once', async () => {
  process.env.RESEND_API_KEY = 'test-key';
  await reset();
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => ({ id: `msg-${sent.length}` }) };
  };
  try {
    const personal = await subscribe('status.fan@example.com', { topics: ['status'] });
    await subscribe('updates.fan@example.com', { topics: ['updates'] });

    const baseline = await maybeNotifyStatus(snapshotFor('operational'));
    assert.equal(baseline.changed, false);
    assert.equal(baseline.notified, 0);
    assert.equal(sent.length, 0, 'a baseline observation must not email anyone');

    const change = await maybeNotifyStatus(snapshotFor('outage'));
    assert.equal(change.changed, true);
    assert.equal(change.state, 'outage');
    assert.equal(change.previous, 'operational');
    assert.equal(change.notified, 1);
    assert.equal(change.failed, 0);
    assert.equal(sent.length, 1, 'one message per recipient, never a shared recipient list');
    assert.match(sent[0].url, /^https:\/\/api\.resend\.com\/emails$/);
    assert.equal(sent[0].headers.Authorization, 'Bearer test-key');
    assert.equal(sent[0].body.from, DEFAULT_FROM);
    assert.deepEqual(sent[0].body.to, ['status.fan@example.com']);
    assert.match(sent[0].body.subject, /outage/);
    assert.match(sent[0].body.html, /unsubscribe\?token=/);
    assert.match(sent[0].body.text, new RegExp(`unsubscribe\\?token=${personal.token}`));

    const recorded = await getMeta('statusState');
    assert.equal(recorded.state, 'outage');

    const repeat = await maybeNotifyStatus(snapshotFor('outage'));
    assert.equal(repeat.changed, false);
    assert.equal(sent.length, 1, 'the same state never mails twice');

    const skewed = await maybeNotifyStatus(snapshotFor('operational'));
    assert.equal(skewed.changed, true);
    assert.equal(skewed.skipped, 'cooldown');
    assert.equal(sent.length, 1, 'the cooldown lock stops a flapping state from spamming inboxes');

    await delTemp('status:notify:lock');
    const degraded = await maybeNotifyStatus(snapshotFor('degraded'));
    assert.equal(degraded.changed, true);
    assert.equal(degraded.notified, 1, 'a new transition after the cooldown mails again');
    assert.equal(sent.length, 2);
    assert.match(sent[1].body.subject, /degraded performance/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a Resend rejection is reported, not thrown, and no recipient is told they were notified', async () => {
  process.env.RESEND_API_KEY = 'test-key';
  await reset();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({ message: 'API key is invalid', name: 'validation_error' }) });
  try {
    assert.ok((await listSubscribers({ topic: 'status' })).length > 0);
    await maybeNotifyStatus(snapshotFor('operational')); // baseline
    const failed = await maybeNotifyStatus(snapshotFor('outage'));
    assert.equal(failed.changed, true);
    assert.equal(failed.notified, 0);
    assert.equal(failed.failed, 1);
    assert.match(failed.error, /API key is invalid/);
    assert.equal((await getMeta('statusState')).state, 'outage', 'the state still advances so one bad send cannot repeat');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.RESEND_API_KEY;
  }
});

test('unknown states are ignored rather than mailed as an outage', async () => {
  process.env.RESEND_API_KEY = 'test-key';
  await reset();
  try {
    assert.deepEqual(await maybeNotifyStatus({ overall: { state: 'unknown' }, services: [] }), { skipped: 'unknown_state' });
    assert.deepEqual(await maybeNotifyStatus({}), { skipped: 'unknown_state' });
    assert.equal(await getMeta('statusState'), null);
  } finally {
    delete process.env.RESEND_API_KEY;
  }
});

test('a transition with no status subscribers mails nobody and holds no lock', async () => {
  process.env.RESEND_API_KEY = 'test-key';
  await unsubAllStatus();
  await reset();
  try {
    await maybeNotifyStatus(snapshotFor('operational'));
    const change = await maybeNotifyStatus(snapshotFor('outage'));
    assert.equal(change.changed, true);
    assert.equal(change.notified, 0);
    assert.equal(await getTemp('status:notify:lock'), null, 'nothing was sent, so nothing should be cooled down');
  } finally {
    delete process.env.RESEND_API_KEY;
  }
});
