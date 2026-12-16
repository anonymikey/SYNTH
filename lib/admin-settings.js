import { getMeta, setMeta } from './db.js';

export const DEFAULT_ADMIN_SETTINGS = {
  idleDays: 90,
  warningGraceDays: 14,
  idleEmailSubject: 'Your SYNTH account will be deleted soon',
  idleEmailBody:
    'Hi,\n\nYour SYNTH account has been inactive for {idleDays} days. To keep your account and saved chats and projects, sign in before {deletionDate}.\n\nIf you do not sign in, your account and all saved data will be deleted on {deletionDate}.\n\nOpen SYNTH: {siteUrl}',
};

function normalizeNumber(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function normalizeAdminSettings(value) {
  const v = value && typeof value === 'object' ? value : {};
  return {
    idleDays: normalizeNumber(v.idleDays, DEFAULT_ADMIN_SETTINGS.idleDays, 1, 3650),
    warningGraceDays: normalizeNumber(v.warningGraceDays, DEFAULT_ADMIN_SETTINGS.warningGraceDays, 1, 90),
    idleEmailSubject: typeof v.idleEmailSubject === 'string' && v.idleEmailSubject.trim()
      ? v.idleEmailSubject.trim().slice(0, 200)
      : DEFAULT_ADMIN_SETTINGS.idleEmailSubject,
    idleEmailBody: typeof v.idleEmailBody === 'string' && v.idleEmailBody.trim()
      ? v.idleEmailBody.trim().slice(0, 4000)
      : DEFAULT_ADMIN_SETTINGS.idleEmailBody,
  };
}

export async function getAdminSettings() {
  try {
    const stored = await getMeta('adminSettings');
    return normalizeAdminSettings(stored);
  } catch {
    return normalizeAdminSettings(null);
  }
}

export async function setAdminSettings(value) {
  const normalized = normalizeAdminSettings(value);
  await setMeta('adminSettings', normalized);
  return normalized;
}
