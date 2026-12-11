// Server-side skill storage. The browser never holds authority over a skill.
// Upstash Redis through lib/db.js when configured, in-memory for local dev and tests.
// Each skill is its own field in the scope hash, so two saves cannot overwrite each other.
// A save also carries the version the user edited; an old version is refused with 409.
import { randomBytes } from 'node:crypto';
import { claimTemp, getTemp, hashDelField, hashGetAllJSON, hashPutVersioned, releaseTemp } from './db.js';
import { normalizeSkill, SKILL_LIMITS } from './skills.js';

const TTL = 365 * 24 * 60 * 60;
const clean = (owner) => String(owner || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

export function skillKey(scope, owner) {
  return `skills:${scope === 'workspace' ? 'workspace' : 'personal'}:${clean(owner) || 'unknown'}`;
}

// A skill name is unique in one scope. The claim holds the id that owns the name.
export const skillNameKey = (scope, owner, name) => `${skillKey(scope, owner)}:name:${String(name || '')}`;

const conflict = (name) => ({
  ok: false,
  status: 409,
  error: `A skill named “${name}” already exists in this scope. Choose another name.`,
});

// One write at a time for a scope, so a check and its write cannot interleave.
const locks = new Map();
async function withLock(key, task) {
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

export async function listSkills(scope, owner) {
  const rows = await hashGetAllJSON(skillKey(scope, owner));
  return Object.values(rows)
    .map((item) => normalizeSkill(item))
    .filter((result) => result.ok)
    .map((result) => result.skill)
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Creates or updates one skill. An update keeps the id and moves the version forward.
// baseVersion is the version the user edited; a different stored version means a conflict.
export async function saveSkill(input, { scope = 'personal', owner, baseVersion } = {}) {
  const result = normalizeSkill({ ...input, scope });
  if (!result.ok) return { ...result, status: 400 };
  const wanted = result.skill;
  return withLock(skillKey(scope, owner), async () => {
    const list = await listSkills(scope, owner);
    const existing = wanted.id ? list.find((skill) => skill.id === wanted.id) : null;
    if (wanted.id && !existing) {
      return { ok: false, status: 404, error: 'That skill was not found. Reload the list and try again.' };
    }
    if (list.some((skill) => skill.name === wanted.name && skill.id !== (existing?.id || ''))) return conflict(wanted.name);
    if (!existing && list.length >= SKILL_LIMITS.skills) {
      return { ok: false, status: 409, error: `You can keep ${SKILL_LIMITS.skills} skills in one scope. Remove one first.` };
    }
    const expected = existing
      ? (Number.isInteger(baseVersion) && baseVersion >= 0 ? baseVersion : existing.version)
      : 0;
    const now = Date.now();
    const saved = {
      ...wanted,
      id: existing?.id || `sk_${randomBytes(9).toString('base64url')}`,
      version: existing ? existing.version + 1 : 1,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      // An imported skill stays off, and keeps the review note, until the user turns it on.
      needsReview: wanted.needsReview === true && wanted.enabled === false,
    };
    // Reserve the name before the write, so two instances cannot both take the same name.
    if (!existing || existing.name !== wanted.name) {
      const claimed = await claimTemp(skillNameKey(scope, owner, wanted.name), saved.id, TTL);
      if (!claimed) {
        const holder = await getTemp(skillNameKey(scope, owner, wanted.name));
        if (holder !== saved.id) return conflict(wanted.name);
      }
    }
    const written = await hashPutVersioned(skillKey(scope, owner), saved.id, expected, saved);
    if (!written) {
      if (!existing) await releaseTemp(skillNameKey(scope, owner, wanted.name), saved.id).catch(() => false);
      return { ok: false, status: 409, conflict: true, error: 'This skill changed since you opened it. Reload the list and try again.' };
    }
    if (existing && existing.name !== wanted.name) {
      await releaseTemp(skillNameKey(scope, owner, existing.name), existing.id).catch(() => false);
    }
    return { ok: true, skill: saved };
  });
}

export async function deleteSkill(id, { scope = 'personal', owner } = {}) {
  const target = String(id || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(target)) return { ok: false, status: 400, error: 'That skill id is not valid.' };
  return withLock(skillKey(scope, owner), async () => {
    const found = (await listSkills(scope, owner)).find((skill) => skill.id === target);
    if (!found) return { ok: false, status: 404, error: 'That skill was not found.' };
    await hashDelField(skillKey(scope, owner), target);
    await releaseTemp(skillNameKey(scope, owner, found.name), found.id).catch(() => false);
    return { ok: true, deleted: target };
  });
}
