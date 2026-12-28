import { getMeta, setMeta, getTemp, putTemp, claimTempMs } from './db.js';
import { normalizeSetting, CACHE_MS, MAINTENANCE_STORE_KEY, decide, isOwnerRequest, renderMaintenanceHtml } from './maintenance-config.js';

export * from './maintenance-config.js';

// ---------- storage (Node runtime) ----------


let cache = { at: 0, value: null, promise: null };

export function clearMaintenanceCache() {
  cache = { at: 0, value: null, promise: null };
}

export async function loadStoredSetting() {
  if (cache.value && Date.now() - cache.at < CACHE_MS) return cache.value;
  if (cache.promise) return cache.promise;
  cache.promise = (async () => {
    try {
      const raw = await getMeta(MAINTENANCE_STORE_KEY);
      return normalizeSetting(raw);
    } catch (error) {
      // Fail open: a store problem never blocks the site.
      console.error('[maintenance] could not read the setting; site stays open:', error?.message || error);
      return normalizeSetting(null);
    } finally {
      cache.promise = null;
    }
  })();
  const value = await cache.promise;
  cache = { at: Date.now(), value, promise: null };
  return value;
}

export async function saveStoredSetting(setting) {
  await setMeta(MAINTENANCE_STORE_KEY, setting);
  clearMaintenanceCache();
  return normalizeSetting(setting);
}

// ---------- request guard (Node runtime) ----------
// Vercel Services do not support middleware, so enforcement lives here and
// is called at the top of every non-allow-listed API route handler, and from
// the root layout for pages. Fail open: a store problem leaves the site open
// (loadStoredSetting already falls back to the open default).
// The owner check uses request.headers only when a real HTTP request is present.
// When request is null (e.g. test import) we skip owner check to avoid importing
// next/headers which breaks bare Node tests.
function maintenanceHeaders(decision) {
  const headers = {
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
    'X-Robots-Tag': 'noindex, nofollow',
  };
  if (decision.retryAfter !== null && decision.retryAfter !== undefined) {
    headers['Retry-After'] = String(decision.retryAfter);
  }
  return headers;
}

// Returns a 503 JSON response while maintenance is active, or null to pass.
export async function maintenanceApiBlock(pathname, request) {
  const setting = await loadStoredSetting();
  // Only check owner when request has headers (real HTTP incoming request).
  // In test imports where request==null we skip the auth import to avoid
  // next/headers resolution errors.
  let owner = false;
  if (request && typeof request.headers?.get === 'function') {
    owner = await isOwnerRequest(request, process.env);
  }
  const decision = decide({ pathname, setting, isOwner: owner, now: Date.now() });
  if (!decision) return null;
  return Response.json(
    { ok: false, maintenance: true, message: decision.message, endsAt: decision.endsAt },
    { status: 503, headers: maintenanceHeaders(decision) },
  );
}

// For the root layout: returns the setting to show as the maintenance page,
// or null when the visitor may see the real page. The layout has no pathname.
// isOwner comes from the layout's owner-cookie check so the owner can still
// use the whole platform while maintenance is on.
export async function activeMaintenanceForVisitor(isOwner = false) {
  const setting = await loadStoredSetting();
  const decision = decide({ pathname: '/__page__', setting, isOwner: Boolean(isOwner), now: Date.now() });
  if (!decision) return null;
  return { setting, decision };
}

export function maintenancePageResponse(setting, decision) {
  return new Response(renderMaintenanceHtml(setting), {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...maintenanceHeaders(decision) },
  });
}

// Simple per-key rate limit built on the existing atomic temp claim.
// Keyed by a hash so no raw address or cookie value is stored.
export async function allowMaintenanceSave(key) {
  const safe = String(key || 'owner').replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 80) || 'owner';
  const minute = Math.floor(Date.now() / 60_000);
  for (let n = 0; n < 10; n += 1) {
    const slot = `maint:rate:${safe}:${minute}:${n}`;
    const ok = await claimTempMs(slot, '1', 65_000).catch(() => false);
    if (ok) return true;
  }
  return false;
}
