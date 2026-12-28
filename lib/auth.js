import crypto from 'crypto';
import { cookies } from 'next/headers.js';

// HMAC-SHA256 helper shared with maintenance-config (edge-safe WebCrypto copy)
export const adminToken = () => crypto.createHmac('sha256', process.env.ADMIN_PASSWORD || '').update('synthai-admin').digest('hex');

// The owner is configured only when a password is set. Without one, every
// owner check fails closed: no token ever matches.
export function adminConfigured() {
  return Boolean(String(process.env.ADMIN_PASSWORD || '').trim());
}
// Both the owner password and the workspace id must be configured. A missing value never grants access.
export function ownerConfigured() {
  return Boolean(String(process.env.ADMIN_PASSWORD || '').trim()) && Boolean(String(process.env.SYNTH_WORKSPACE_ID || '').trim());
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

// Checks the owner cookie against ADMIN_PASSWORD only. Maintenance uses this
// so the owner can always sign in and switch maintenance off, even when
// SYNTH_WORKSPACE_ID is missing. Accepts an optional request object (route
// handlers) or falls back to next/headers cookies() in try/catch.
export async function isOwnerSession(request) {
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

// Workspace owner: needs both ADMIN_PASSWORD and SYNTH_WORKSPACE_ID.
export async function isAdmin(request) {
  if (!ownerConfigured()) return false;
  return isOwnerSession(request);
}

export function readCookieValue(header, name) {
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return '';
}