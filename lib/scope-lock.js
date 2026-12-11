// One write at a time for a storage scope, so a check and its write cannot interleave.
// With Redis the lock lives in Redis (SET NX PX), so every server instance shares it. Without Redis
// one process owns the data anyway, so a small in-process queue is enough.
import { randomBytes } from 'node:crypto';
import { claimTempMs, persistent, releaseTemp } from './db.js';

const locks = new Map();
const LOCK_TTL_MS = 5000;
const WAIT_MS = 4000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function localLock(key, task) {
  const previous = locks.get(key) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const queued = previous.then(() => gate);
  locks.set(key, queued);
  await previous.catch(() => {});
  try { return await task(); }
  finally {
    release();
    if (locks.get(key) === queued) locks.delete(key);
  }
}

export async function withLock(key, task) {
  if (!persistent) return localLock(key, task);
  const token = randomBytes(12).toString('base64url');
  const lockKey = `lock:${key}`;
  const until = Date.now() + WAIT_MS;
  let held = false;
  while (!held) {
    held = await claimTempMs(lockKey, token, LOCK_TTL_MS).catch(() => false);
    if (held) break;
    if (Date.now() > until) throw new Error('This workspace is busy. Try again in a moment.');
    await sleep(20 + Math.floor(Math.random() * 40));
  }
  try { return await task(); }
  finally { await releaseTemp(lockKey, token).catch(() => false); }
}
