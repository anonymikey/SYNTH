// Basic rate limit for the skills, design-system and connection APIs, per browser id.
// Time-bucketed keys roll over by themselves.
import { hincrExpiring } from './db.js';

export const SKILL_RATE = Object.freeze({ read: 120, readWindow: 60, write: 30, writeWindow: 600 });
export const DESIGN_RATE = Object.freeze({ read: 120, readWindow: 60, write: 30, writeWindow: 600 });
// A connection tool call is the costly one, so it has its own small per-minute budget.
export const CONNECT_RATE = Object.freeze({ read: 120, readWindow: 60, write: 30, writeWindow: 600, call: 20, callWindow: 60 });

const TABLES = { designs: DESIGN_RATE, connections: CONNECT_RATE, skills: SKILL_RATE };
const groupOf = (kind) => (kind === 'designs' || kind === 'connections' ? kind : 'skills');
const modeOf = (action) => (action === 'write' ? 'write' : action === 'call' ? 'call' : 'read');

const clean = (owner) => String(owner || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'unknown';
const limits = (kind, action) => {
  const table = TABLES[groupOf(kind)];
  const mode = modeOf(action);
  if (mode === 'write') return { limit: table.write, window: table.writeWindow };
  if (mode === 'call') return { limit: table.call, window: table.callWindow };
  return { limit: table.read, window: table.readWindow };
};

export function rateBucket(kind, action, now = Date.now()) {
  const { window } = limits(kind, action);
  return Math.floor(now / 1000 / window);
}

export async function allowRate(kind, owner, action = 'read', now = Date.now()) {
  const group = groupOf(kind);
  const mode = modeOf(action);
  const { limit, window } = limits(group, mode);
  const key = `${group}:rate:${mode}:${rateBucket(group, mode, now)}`;
  const used = Number(await hincrExpiring(key, clean(owner), 1, window * 2)) || 0;
  return { ok: used <= limit, used, remaining: Math.max(0, limit - used), retryAfter: window };
}

export const allowSkillRequest = (owner, action = 'read', now = Date.now()) => allowRate('skills', owner, action, now);
export const allowDesignRequest = (owner, action = 'read', now = Date.now()) => allowRate('designs', owner, action, now);
export const allowConnectionRequest = (owner, action = 'read', now = Date.now()) => allowRate('connections', owner, action, now);
