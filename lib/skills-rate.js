// Basic rate limit for /api/skills, per browser id. Time-bucketed keys roll over by themselves.
import { hincrExpiring } from './db.js';

export const SKILL_RATE = Object.freeze({ read: 120, readWindow: 60, write: 30, writeWindow: 600 });

const clean = (owner) => String(owner || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'unknown';
const limits = (action) => (action === 'write'
  ? { limit: SKILL_RATE.write, window: SKILL_RATE.writeWindow }
  : { limit: SKILL_RATE.read, window: SKILL_RATE.readWindow });

export function rateBucket(action, now = Date.now()) {
  const { window } = limits(action);
  return Math.floor(now / 1000 / window);
}

export async function allowSkillRequest(owner, action = 'read', now = Date.now()) {
  const kind = action === 'write' ? 'write' : 'read';
  const { limit, window } = limits(kind);
  const key = `skills:rate:${kind}:${rateBucket(kind, now)}`;
  const used = Number(await hincrExpiring(key, clean(owner), 1, window * 2)) || 0;
  return { ok: used <= limit, used, remaining: Math.max(0, limit - used), retryAfter: window };
}
