import crypto from 'crypto';
import { cookies } from 'next/headers';

// HMAC-SHA256 helper shared with maintenance-config (edge-safe WebCrypto copy)
export const adminToken = () => crypto.createHmac('sha256', process.env.ADMIN_PASSWORD || '').update('synthai-admin').digest('hex');

// The owner is configured only when a password is set. Without one, every
// owner check fails closed: no token ever matches.
export function adminConfigured() {
  return Boolean(String(process.env.ADMIN_PASSWORD || '').trim());
}
export const ownerConfigured = adminConfigured;

// Constant-time check of a presented owner token. Used by edge middleware
// through lib/maintenance-config.js (edge-safe WebCrypto copy) and by route
// handlers that receive a request object (for example in tests).
export function adminTokenMatches(value) {
  if (!adminConfigured()) return false;
  const a = Buffer.from(String(value || ''));
  const b = Buffer.from(adminToken());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// The owner can always sign in and switch maintenance off.
// Accepts an optional request object (route handlers) or falls back to
// next/headers cookies() in try/catch (edge-safe: no node:crypto import here).
export async function isAdmin(request) {
  if (!adminConfigured()) return false;
  if (request && typeof request.headers?.get === 'function') {
    return adminTokenMatches(readCookieValue(request.headers.get('cookie') || '', 'synthai_admin'));
  }
  try {
    const store = await cookies();
    return adminTokenMatches(store.get('synthai_admin')?.value || '');
  } catch {
    return false;
  }
}

export function readCookieValue(header, name) {
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return '';
}