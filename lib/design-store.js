// Server-side design-system storage. Same rules as skills: one field per item, a version check,
// unique names in a scope, a cap, and one default per scope.
import { randomBytes } from 'node:crypto';
import { claimTemp, delTemp, getTemp, hashDelField, hashGetAllJSON, hashPutVersioned, putTemp, releaseTemp } from './db.js';
import { contrastReport, DESIGN_LIMITS, normalizeDesignSystem } from './design-tokens.js';
import { withLock } from './scope-lock.js';

const TTL = 365 * 24 * 60 * 60;
const clean = (owner) => String(owner || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

export function designKey(scope, owner) {
  return `designs:${scope === 'workspace' ? 'workspace' : 'personal'}:${clean(owner) || 'unknown'}`;
}
export const designNameKey = (scope, owner, name) => `${designKey(scope, owner)}:name:${String(name || '')}`;
export const designDefaultKey = (scope, owner) => `${designKey(scope, owner)}:default`;

const conflict = (name) => ({
  ok: false,
  status: 409,
  error: `A design system named “${name}” already exists in this scope. Choose another name.`,
});

export async function listDesignSystems(scope, owner) {
  const rows = await hashGetAllJSON(designKey(scope, owner));
  const defaultId = await getTemp(designDefaultKey(scope, owner)).catch(() => '');
  return Object.values(rows)
    .map((item) => normalizeDesignSystem(item))
    .filter((result) => result.ok)
    .map((result) => ({ ...result.system, isDefault: Boolean(defaultId) && result.system.id === defaultId }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveDesignSystem(input, { scope = 'personal', owner, baseVersion } = {}) {
  const result = normalizeDesignSystem({ ...input, scope });
  if (!result.ok) return { ...result, status: 400 };
  const wanted = result.system;
  return withLock(designKey(scope, owner), async () => {
    const list = await listDesignSystems(scope, owner);
    const existing = wanted.id ? list.find((item) => item.id === wanted.id) : null;
    if (wanted.id && !existing) {
      return { ok: false, status: 404, error: 'That design system was not found. Reload the list and try again.' };
    }
    if (list.some((item) => item.name === wanted.name && item.id !== (existing?.id || ''))) return conflict(wanted.name);
    if (!existing && list.length >= DESIGN_LIMITS.systems) {
      return { ok: false, status: 409, error: `You can keep ${DESIGN_LIMITS.systems} design systems in one scope. Remove one first.` };
    }
    const expected = existing
      ? (Number.isInteger(baseVersion) && baseVersion >= 0 ? baseVersion : existing.version)
      : 0;
    const now = Date.now();
    const saved = {
      ...wanted,
      id: existing?.id || `ds_${randomBytes(9).toString('base64url')}`,
      version: existing ? existing.version + 1 : 1,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    if (!existing || existing.name !== wanted.name) {
      const claimed = await claimTemp(designNameKey(scope, owner, wanted.name), saved.id, TTL);
      if (!claimed) {
        const holder = await getTemp(designNameKey(scope, owner, wanted.name));
        if (holder !== saved.id) return conflict(wanted.name);
      }
    }
    const written = await hashPutVersioned(designKey(scope, owner), saved.id, expected, saved);
    if (!written) {
      if (!existing) await releaseTemp(designNameKey(scope, owner, wanted.name), saved.id).catch(() => false);
      return { ok: false, status: 409, conflict: true, error: 'This design system changed since you opened it. Reload the list and try again.' };
    }
    if (existing && existing.name !== wanted.name) {
      await releaseTemp(designNameKey(scope, owner, existing.name), existing.id).catch(() => false);
    }
    return { ok: true, system: { ...saved, isDefault: Boolean(existing?.isDefault) } };
  });
}

export async function deleteDesignSystem(id, { scope = 'personal', owner } = {}) {
  const target = String(id || '').trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(target)) return { ok: false, status: 400, error: 'That design system id is not valid.' };
  return withLock(designKey(scope, owner), async () => {
    const found = (await listDesignSystems(scope, owner)).find((item) => item.id === target);
    if (!found) return { ok: false, status: 404, error: 'That design system was not found.' };
    await hashDelField(designKey(scope, owner), target);
    await releaseTemp(designNameKey(scope, owner, found.name), found.id).catch(() => false);
    if (found.isDefault) await delTemp(designDefaultKey(scope, owner)).catch(() => false);
    return { ok: true, deleted: target };
  });
}

// One default per scope. A system that fails WCAG AA cannot become the default.
export async function setDefaultDesignSystem(id, { scope = 'personal', owner } = {}) {
  const target = String(id || '').trim();
  if (!target) {
    await delTemp(designDefaultKey(scope, owner));
    return { ok: true, defaultId: '' };
  }
  return withLock(designKey(scope, owner), async () => {
    const found = (await listDesignSystems(scope, owner)).find((item) => item.id === target);
    if (!found) return { ok: false, status: 404, error: 'That design system was not found.' };
    const report = contrastReport(found);
    if (!report.pass) {
      return {
        ok: false,
        status: 409,
        error: `This design system fails the contrast check in ${report.failures} pair${report.failures === 1 ? '' : 's'}. Fix the colours before you set it as default.`,
      };
    }
    await putTemp(designDefaultKey(scope, owner), target, TTL);
    return { ok: true, defaultId: target };
  });
}
