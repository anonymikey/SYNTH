import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCK_TTL_MS, LOCK_WAIT_MS, withLock } from '../lib/scope-lock.js';
import { saveSkill } from '../lib/skill-store.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('one scope runs one task at a time, in the order it was asked', async () => {
  const order = [];
  const task = (name, ms) => async () => {
    order.push(`start:${name}`);
    await wait(ms);
    order.push(`end:${name}`);
  };
  await Promise.all([
    withLock('scope-test', task('a', 25)),
    withLock('scope-test', task('b', 1)),
    withLock('scope-test', task('c', 1)),
  ]);
  assert.deepEqual(order, ['start:a', 'end:a', 'start:b', 'end:b', 'start:c', 'end:c']);
});

test('a failed task does not block the next one, and other scopes do not wait', async () => {
  const order = [];
  await assert.rejects(() => withLock('scope-fail', async () => { order.push('fail'); throw new Error('boom'); }));
  await withLock('scope-fail', async () => { order.push('after'); });
  assert.deepEqual(order, ['fail', 'after']);
  const both = await Promise.all([
    withLock('scope-one', async () => { await wait(10); return 1; }),
    withLock('scope-two', async () => 2),
  ]);
  assert.deepEqual(both, [1, 2]);
});

test('a shared lock fails closed: no lock, no task, no write', async () => {
  let ran = 0;
  await assert.rejects(
    () => withLock('scope-busy', async () => { ran += 1; }, { persistent: true, waitMs: 40, claim: async () => false }),
    /busy/,
  );
  assert.equal(ran, 0, 'the task must not run without the lock');
});

test('a shared lock fails closed when the lock store errors', async () => {
  let ran = 0;
  await assert.rejects(
    () => withLock('scope-error', async () => { ran += 1; }, { persistent: true, waitMs: 40, claim: async () => { throw new Error('store down'); } }),
    /busy/,
  );
  assert.equal(ran, 0);
});

test('a held shared lock is released after the task, even when the task throws', async () => {
  const log = [];
  const claim = async (key, token, ttl) => { log.push(['claim', key, ttl]); return true; };
  const release = async (key, token) => { log.push(['release', key]); return true; };
  await withLock('scope-held', async () => 'done', { persistent: true, claim, release });
  assert.deepEqual(log, [['claim', 'lock:scope-held', LOCK_TTL_MS], ['release', 'lock:scope-held']]);
  log.length = 0;
  await assert.rejects(() => withLock('scope-held', async () => { throw new Error('boom'); }, { persistent: true, claim, release }));
  assert.deepEqual(log.at(-1), ['release', 'lock:scope-held'], 'the lock is always released');
});

test('the lock outlives the slowest save by a wide margin', async () => {
  assert.ok(LOCK_TTL_MS > LOCK_WAIT_MS, 'the TTL must exceed the wait');
  let slowest = 0;
  for (let i = 0; i < 10; i += 1) {
    const start = performance.now();
    const saved = await saveSkill(
      { name: `slow-${i}`, description: 'Use when answers must stay short and true.', instructions: 'Keep answers short and true.', enabled: true },
      { scope: 'personal', owner: 'lock-timing-user' },
    );
    assert.equal(saved.ok, true);
    slowest = Math.max(slowest, performance.now() - start);
  }
  assert.ok(slowest < LOCK_TTL_MS, `slowest save ${Math.round(slowest)}ms must stay under the ${LOCK_TTL_MS}ms lock`);
  assert.ok(LOCK_TTL_MS >= 30000, 'the lock TTL is at least 30 seconds');
});
