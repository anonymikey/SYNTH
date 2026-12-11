import test from 'node:test';
import assert from 'node:assert/strict';
import { withLock } from '../lib/scope-lock.js';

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
