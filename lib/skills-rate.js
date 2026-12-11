// Basic rate limit for the skills and design-system APIs, per browser id.
// Time-bucketed keys roll over by themselves.
import { hincrExpiring } from './db.js';

export const SKILL_RATE = Object.freeze({ read: 120, readWindow: 60, write: 30, writeWindow: 600 });
export const DESIGN_RATE = Object.freeze({ read: 120, readWindow: 60, write: 30, writeWindow: 600 });

const clean = (owner) => String(owner || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'unknown';
const limits = (kind, action) => {
  const table = kind === 'designs' ? DESIGN_RATE : SKILL_RATE;
  return action === 'write'
    ? { limit: table.write, window: table.writeWindow }
    : { limit: table.read, window: table.readWindow };
};

export function rateBucket(kind, action, now = Date.now()) {
  const { window } = limits(kind, action);
  return Math.floor(now / 1000 / window);
}

export async function allowRate(kind, owner, action = 'read', now = Date.now()) {
  const group = kind === 'designs' ? 'designs' : 'skills';
  const mode = action === 'write' ? 'write' : 'read';
  const { limit, window } = limits(group, mode);
  const key = `${group}:rate:${mode}:${rateBucket(group, mode, now)}`;
  const used = Number(await hincrExpiring(key, clean(owner), 1, window * 2)) || 0;
  return { ok: used <= limit, used, remaining: Math.max(0, limit - used), retryAfter: window };
}

export const allowSkillRequest = (owner, action = 'read', now = Date.now()) => allowRate('skills', owner, action, now);
export const allowDesignRequest = (owner, action = 'read', now = Date.now()) => allowRate('designs', owner, action, now);
