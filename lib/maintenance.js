import { getMeta, setMeta, getTemp, putTemp, claimTempMs } from './db.js';
import { normalizeSetting, CACHE_MS, MAINTENANCE_STORE_KEY } from './maintenance-config.js';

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
