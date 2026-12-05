import test from 'node:test';
import assert from 'node:assert/strict';

// The unsubscribe HMAC reads this at call time; set it before the module is imported for clarity.
process.env.EMAIL_UNSUBSCRIBE_SECRET = 'test-unsubscribe-secret';
const { subscribe, listSubscribers, unsubscribe, unsubscribeToken, validEmail, TOPICS } = await import('../lib/subscribers.js');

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
