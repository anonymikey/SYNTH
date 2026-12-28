import { isOwnerSession, adminConfigured } from '../../../../lib/auth.js';
import { persistent, addEvent } from '../../../../lib/db.js';
import { loadStoredSetting, saveStoredSetting, validateSave, normalizeSetting, publicPayload, allowMaintenanceSave, stateAt, upcomingStart, forceOff } from '../../../../lib/maintenance.js';
import { hasSameOrigin } from '../../../../lib/github-route.js';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

const NO_CACHE = { 'Cache-Control': 'no-store' };
const MAX_BODY = 12000;
const OWNER_ONLY = 'Only the owner can change the maintenance settings.';
const NOT_CONFIGURED = 'The owner password is not set on the server.';

function view(setting) {
  const now = Date.now();
  const state = stateAt(setting, now);
  const upcoming = upcomingStart(setting, now);
  return {
    ...setting,
    contact: setting.contact || '',
    state,
    active: state === 'active',
    forceOff: forceOff(),
    ownerConfigured: adminConfigured(),
    persistent,
    upcoming,
    publicStatus: publicPayload(setting, now),
    endsInSeconds: setting.endsAt && state !== 'ended' ? Math.max(0, Math.ceil((Date.parse(setting.endsAt) - now) / 1000)) : null,
    startsInSeconds: setting.startsAt && state === 'scheduled' ? Math.max(0, Math.ceil((Date.parse(setting.startsAt) - now) / 1000)) : null,
  };
}

export async function GET(request) {
  if (!adminConfigured()) return Response.json({ ok: false, error: NOT_CONFIGURED }, { status: 503, headers: NO_CACHE });
  if (!await isOwnerSession(request)) return Response.json({ ok: false, error: OWNER_ONLY }, { status: 401, headers: NO_CACHE });
  try {
    const setting = await loadStoredSetting();
    return Response.json({ ok: true, setting: view(setting) }, { headers: NO_CACHE });
  } catch {
    return Response.json({ ok: false, error: 'The maintenance setting could not be read.' }, { status: 500, headers: NO_CACHE });
  }
}

export async function POST(request) {
  if (!adminConfigured()) return Response.json({ ok: false, error: NOT_CONFIGURED }, { status: 503, headers: NO_CACHE });
  if (!await isOwnerSession(request)) return Response.json({ ok: false, error: OWNER_ONLY }, { status: 401, headers: NO_CACHE });
  if (!hasSameOrigin(request)) {
    return Response.json({ ok: false, error: 'This request came from another site. Reload the Admin page and try again.' }, { status: 403, headers: NO_CACHE });
  }
  if (!persistent) return Response.json({ ok: false, error: 'Persistent storage is unavailable.' }, { status: 503, headers: NO_CACHE });

  // Rate limit on the owner cookie hash (never the raw cookie).
  const keyRaw = request.headers.get('cookie') || '';
  let rateKey = 'owner';
  try {
    const { createHash } = await import('node:crypto');
    rateKey = createHash('sha256').update(keyRaw).digest('hex').slice(0, 32);
  } catch {}
  let allowed = true;
  try { allowed = await allowMaintenanceSave(rateKey); } catch { allowed = true; }
  if (!allowed) {
    return Response.json({ ok: false, error: 'Too many saves. Wait a minute and try again.' }, { status: 429, headers: { ...NO_CACHE, 'Retry-After': '60' } });
  }

  const declared = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > MAX_BODY) {
    return Response.json({ ok: false, error: 'That settings data is too large.' }, { status: 413, headers: NO_CACHE });
  }
  let raw;
  try { raw = await request.text(); } catch { return Response.json({ ok: false, error: 'The settings could not be read.' }, { status: 400, headers: NO_CACHE }); }
  if (raw.length > MAX_BODY) return Response.json({ ok: false, error: 'That settings data is too large.' }, { status: 413, headers: NO_CACHE });
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { return Response.json({ ok: false, error: 'The settings data is not valid JSON.' }, { status: 400, headers: NO_CACHE }); }

  const current = await loadStoredSetting().catch(() => normalizeSetting(null));
  const base = Number(body?.baseVersion);
  if (!Number.isInteger(base) || base !== Number(current.updatedAt || 0)) {
    return Response.json({ ok: false, error: 'These settings changed since you loaded them. Reload and try again.', conflict: true }, { status: 409, headers: NO_CACHE });
  }

  const check = validateSave(body, Date.now());
  if (!check.ok) return Response.json({ ok: false, error: check.error }, { status: check.status || 400, headers: NO_CACHE });

  try {
    const saved = await saveStoredSetting(check.setting);
    // Audit: who and when only, never the message text.
    await addEvent({ mode: 'admin', prompt: 'maintenance-settings-changed', source: 'maintenance', maintenanceMode: saved.mode, endsAt: saved.endsAt || null }).catch(() => {});
    return Response.json({ ok: true, setting: view(saved) }, { headers: NO_CACHE });
  } catch {
    return Response.json({ ok: false, error: 'The settings could not be saved. Try again.' }, { status: 500, headers: NO_CACHE });
  }
}
