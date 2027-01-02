import test from 'node:test';
import assert from 'node:assert/strict';

// The unsubscribe HMAC reads this at call time; set it before the module is imported for clarity.
process.env.EMAIL_UNSUBSCRIBE_SECRET = 'test-unsubscribe-secret';
const { subscribe, subscribeAccount, readAccountTopics, setAccountTopics, listSubscribers, listAccountEmailStatuses, unsubscribe, unsubscribeToken, validEmail, TOPICS } = await import('../lib/subscribers.js');

test('validEmail rejects addresses that could never receive mail', () => {
  for (const bad of ['', '   ', 'nope', 'a@b', 'a@b.c', 'two@@words.com', 'spaces in@mail.com', 'person@exa\nmple.com', `${'x'.repeat(250)}@mail.com`]) {
    assert.equal(validEmail(bad), false, `expected ${JSON.stringify(bad)} to be invalid`);
  }
  for (const good of ['person@example.com', 'First.Last+tag@sub.example.co.uk', '  padded@example.com  ']) {
    assert.equal(validEmail(good), true, `expected ${good} to be valid`);
  }
});

test('subscribing stores one normalised record per address and never drops an existing topic', async () => {
  assert.deepEqual(TOPICS, ['updates', 'status']);

  const first = await subscribe('  First.Subscriber@Example.com  ', { topics: ['status'], source: 'status' });
  assert.equal(first.ok, true);
  assert.equal(first.created, true);
  assert.deepEqual(first.topics, ['status']);
  assert.equal(first.token, unsubscribeToken('first.subscriber@example.com'));

  const again = await subscribe('first.subscriber@example.com', { topics: ['updates'], source: 'dev-updates' });
  assert.equal(again.ok, true);
  assert.equal(again.created, false);
  assert.deepEqual(again.topics, ['updates', 'status'], 'a later signup adds the topic instead of replacing it');

  const stored = (await listSubscribers()).filter((person) => person.email === 'first.subscriber@example.com');
  assert.equal(stored.length, 1);
  assert.equal(stored[0].source, 'status', 'the original signup source is kept');
  assert.equal(stored[0].token, first.token);
});

test('subscriptions ignore unknown topics and reject invalid addresses', async () => {
  assert.deepEqual(await subscribe('not-an-email', { topics: ['updates'] }), { ok: false, error: 'invalid_email' });

  const result = await subscribe('only.known.topics@example.com', { topics: ['updates', 'billing'] });
  assert.deepEqual(result.topics, ['updates'], 'unknown topics are dropped rather than stored');
});

test('listSubscribers filters by topic and only returns valid stored records', async () => {
  await subscribe('status.only@example.com', { topics: ['status'] });
  await subscribe('updates.only@example.com', { topics: ['updates'] });

  const statusList = (await listSubscribers({ topic: 'status' })).map((person) => person.email);
  assert.ok(statusList.includes('status.only@example.com'));
  assert.equal(statusList.includes('updates.only@example.com'), false);

  const updatesList = (await listSubscribers({ topic: 'updates' })).map((person) => person.email);
  assert.ok(updatesList.includes('updates.only@example.com'));
  assert.equal(updatesList.includes('status.only@example.com'), false);

  const all = (await listSubscribers()).map((person) => person.email);
  assert.ok(all.includes('status.only@example.com') && all.includes('updates.only@example.com'));
  assert.ok(all.every(validEmail));
});

test('unsubscribe needs a token that belongs to a stored subscriber and removes them', async () => {
  assert.deepEqual(await unsubscribe('not-a-token'), { ok: false, error: 'invalid_token' });
  assert.deepEqual(await unsubscribe('a'.repeat(40)), { ok: false, error: 'unknown_token' });
  assert.deepEqual(await unsubscribe(''), { ok: false, error: 'invalid_token' });

  const { token } = await subscribe('leaving@example.com', { topics: ['updates', 'status'] });
  const removed = await unsubscribe(token);
  assert.equal(removed.ok, true);
  assert.equal(removed.email, 'leaving@example.com');

  const remaining = (await listSubscribers()).map((person) => person.email);
  assert.equal(remaining.includes('leaving@example.com'), false);
  assert.deepEqual(await unsubscribe(token), { ok: false, error: 'unknown_token' }, 'a link cannot be used twice');
});

test('unsubscribe tokens are stable per address and change only with the secret', () => {
  const token = unsubscribeToken('person@example.com');
  assert.equal(token, unsubscribeToken(' PERSON@Example.com '));

  process.env.EMAIL_UNSUBSCRIBE_SECRET = 'a-different-secret';
  assert.notEqual(unsubscribeToken('person@example.com'), token);

  process.env.EMAIL_UNSUBSCRIBE_SECRET = 'test-unsubscribe-secret';
  assert.equal(unsubscribeToken('person@example.com'), token);
});

test('an account email joins both lists automatically once and keeps its original source', async () => {
  const first = await subscribeAccount('  New.Account@Example.com ');
  assert.equal(first.ok, true);
  assert.equal(first.created, true);
  assert.deepEqual(first.topics, ['updates', 'status']);
  assert.equal(first.token, unsubscribeToken('new.account@example.com'));
  const stored = (await listSubscribers()).find((person) => person.email === 'new.account@example.com');
  assert.equal(stored.source, 'account');

  const again = await subscribeAccount('new.account@example.com');
  assert.equal(again.ok, true);
  assert.equal(again.created, false);
  assert.equal(again.changed, false);
  assert.deepEqual(again.topics, ['updates', 'status']);

  const partial = await subscribe('partial.account@example.com', { topics: ['status'], source: 'status' });
  const kept = await subscribeAccount('partial.account@example.com');
  assert.equal(kept.created, false);
  assert.equal(kept.changed, false);
  assert.deepEqual(kept.topics, ['status'], 'an existing choice is not changed by a sign-in');
  const record = (await listSubscribers()).find((person) => person.email === 'partial.account@example.com');
  assert.equal(record.source, 'status', 'the original signup source is kept');
  assert.equal(record.token, partial.token, 'the unsubscribe token stays the same');

  assert.deepEqual(await subscribeAccount('bad-email'), { ok: false, error: 'invalid_email' });
  assert.deepEqual(await subscribeAccount(''), { ok: false, error: 'invalid_email' });
});

test('an unsubscribed account is not added again until it opts in through a form', async () => {
  const join = await subscribeAccount('left.account@example.com');
  const left = await unsubscribe(join.token);
  assert.equal(left.ok, true);

  const skipped = await subscribeAccount('left.account@example.com');
  assert.equal(skipped.ok, true);
  assert.equal(skipped.created, false);
  assert.equal(skipped.skipped, 'unsubscribed');
  assert.equal((await listSubscribers()).some((person) => person.email === 'left.account@example.com'), false);

  const optIn = await subscribe('left.account@example.com', { topics: ['updates'] });
  assert.equal(optIn.ok, true);
  assert.equal(optIn.created, true);
  const back = await subscribeAccount('left.account@example.com');
  assert.equal(back.ok, true);
  assert.equal(back.changed, false);
  assert.deepEqual(back.topics, ['updates'], 'a sign-in does not add a topic the person left out');
});

test('a user can turn update and status emails on or off for an account', async () => {
  assert.deepEqual(await setAccountTopics('bad-email', ['updates']), { ok: false, error: 'invalid_email' });
  assert.deepEqual(await readAccountTopics('bad-email'), { ok: false, error: 'invalid_email' });

  await subscribeAccount('settings.account@example.com');
  assert.deepEqual(await readAccountTopics('settings.account@example.com'), { ok: true, updates: true, status: true, topics: ['updates', 'status'] });

  const off = await setAccountTopics('settings.account@example.com', []);
  assert.equal(off.ok, true);
  assert.deepEqual([off.updates, off.status], [false, false]);
  assert.deepEqual(await readAccountTopics('settings.account@example.com'), { ok: true, updates: false, status: false, topics: [] });
  assert.equal((await listSubscribers()).some((person) => person.email === 'settings.account@example.com'), false, 'no topics means no mail and no subscriber row');

  const again = await subscribeAccount('settings.account@example.com');
  assert.deepEqual(again.topics, [], 'a later sign-in does not switch mail back on');

  const onlyStatus = await setAccountTopics('settings.account@example.com', ['status', 'billing']);
  assert.equal(onlyStatus.ok, true);
  assert.deepEqual([onlyStatus.updates, onlyStatus.status], [false, true]);
  assert.equal((await listSubscribers({ topic: 'status' })).some((person) => person.email === 'settings.account@example.com'), true);
  assert.equal((await listSubscribers({ topic: 'updates' })).some((person) => person.email === 'settings.account@example.com'), false);

  const { token } = await subscribeAccount('settings.account@example.com');
  await unsubscribe(token);
  assert.deepEqual(await readAccountTopics('settings.account@example.com'), { ok: true, updates: false, status: false, topics: [] });
  await setAccountTopics('settings.account@example.com', ['updates', 'status']);
  assert.equal((await listSubscribers({ topic: 'updates' })).some((person) => person.email === 'settings.account@example.com'), true, 'turning mail on in Settings clears an unsubscribe');
});

test('the admin audience list shows who gets each email and when they opted out', async () => {
  const before = Date.now();
  await subscribeAccount('audience.account@example.com');
  let row = (await listAccountEmailStatuses()).find((person) => person.email === 'audience.account@example.com');
  assert.equal(row.state, 'subscribed');
  assert.equal(row.updates, true);
  assert.equal(row.status, true);
  assert.equal(row.optedOutAt, null);

  const offAt = Date.now();
  await setAccountTopics('audience.account@example.com', ['status']);
  row = (await listAccountEmailStatuses()).find((person) => person.email === 'audience.account@example.com');
  assert.equal(row.state, 'subscribed', 'one topic on is still subscribed');
  assert.equal(row.updates, false);
  assert.equal(row.status, true);
  assert.equal(row.optedOutAt, null);

  const bothOffAt = Date.now();
  await setAccountTopics('audience.account@example.com', []);
  row = (await listAccountEmailStatuses()).find((person) => person.email === 'audience.account@example.com');
  assert.equal(row.state, 'off');
  assert.equal(row.updates, false);
  assert.equal(row.status, false);
  assert.ok(row.optedOutAt >= bothOffAt && row.optedOutAt >= offAt && row.optedOutAt >= before, 'opting out records a time');

  const { token } = await subscribeAccount('audience.left@example.com');
  const leftAt = Date.now();
  await unsubscribe(token);
  row = (await listAccountEmailStatuses()).find((person) => person.email === 'audience.left@example.com');
  assert.equal(row.state, 'unsubscribed');
  assert.equal(row.updates, false);
  assert.equal(row.status, false);
  assert.ok(row.optedOutAt >= leftAt, 'the unsubscribe time is kept for the admin list');

  await subscribe('audience.left@example.com', { topics: ['updates'] });
  row = (await listAccountEmailStatuses()).find((person) => person.email === 'audience.left@example.com');
  assert.equal(row.state, 'subscribed', 'a new opt-in replaces the old unsubscribe row');
  assert.equal(row.updates, true);
  assert.equal(row.status, false);
  assert.equal(row.optedOutAt, null);
});
