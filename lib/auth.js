import crypto from 'crypto';
import { cookies } from 'next/headers';
export const adminToken = () => crypto.createHmac('sha256', process.env.ADMIN_PASSWORD || '').update('synthai-admin').digest('hex');

// The owner is configured only when a password is set. Without one, every
// owner check fails closed: no token ever matches.
export function adminConfigured() {
  return Boolean(String(process.env.ADMIN_PASSWORD || '').trim());
}
export const ownerConfigured = adminConfigured;

export function readCookieValue(header, name) {
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return '';
}

// Constant-time check of a presented owner token. Used by edge middleware
// through lib/maintenance-config.js (edge-safe WebCrypto copy) and by route
// handlers that receive a request object (for example in tests).
export function adminTokenMatches(value) {
  if (!adminConfigured()) return false;
  const a = Buffer.from(String(value || ''));
  const b = Buffer.from(adminToken());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Next 15 reads cookies asynchronously. Await them, so the owner check never logs a warning.
// Callers with a request object (for example the maintenance route) pass it in and
// the cookie is read from its header instead.
export async function isAdmin(request) {
  if (!adminConfigured()) return false;
  if (request && typeof request.headers?.get === 'function') {
    return adminTokenMatches(readCookieValue(request.headers.get('cookie') || '', 'synthai_admin'));
  }
  const store = await cookies();
  const a = Buffer.from(store.get('synthai_admin')?.value || ''), b = Buffer.from(adminToken());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
