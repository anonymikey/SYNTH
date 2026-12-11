// One write at a time for a storage scope, so a check and its write cannot interleave.
// With Redis the lock lives in Redis (SET NX PX), so every server instance shares it. Without Redis
// one process owns the data anyway, so a small in-process queue is enough.
// The lock fails closed: if the lock is not held, the task does not run and no write happens.
import { randomBytes } from 'node:crypto';
import { claimTempMs, persistent, releaseTemp } from './db.js';

const locks = new Map();
// A save is a few short Redis round trips. The lock lives much longer than the slowest save,
// so a slow save cannot lose its lock halfway through.
export const LOCK_TTL_MS = 30000;
export const LOCK_WAIT_MS = 4000;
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

export async function withLock(key, task, options = {}) {
  const claim = options.claim || claimTempMs;
  const release = options.release || releaseTemp;
  const shared = options.persistent ?? persistent;
  const ttlMs = Number(options.ttlMs) > 0 ? Number(options.ttlMs) : LOCK_TTL_MS;
  const waitMs = Number(options.waitMs) >= 0 ? Number(options.waitMs) : LOCK_WAIT_MS;
  if (!shared) return localLock(key, task);
  const token = randomBytes(12).toString('base64url');
  const lockKey = `lock:${key}`;
  const until = Date.now() + waitMs;
  let held = false;
  while (!held) {
    try { held = (await claim(lockKey, token, ttlMs)) === true; }
    catch { held = false; }
    if (held) break;
    if (Date.now() > until) throw new Error('This workspace is busy. Try again in a moment.');
    await sleep(20 + Math.floor(Math.random() * 40));
  }
  try { return await task(); }
  finally { await release(lockKey, token).catch(() => false); }
}
