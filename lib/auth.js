import crypto from 'crypto';
import { cookies } from 'next/headers.js';

export const adminToken = () => crypto.createHmac('sha256', process.env.ADMIN_PASSWORD || '').update('synthai-admin').digest('hex');

// Both the owner password and the workspace id must be configured. A missing value never grants access.
export function ownerConfigured() {
  return Boolean(String(process.env.ADMIN_PASSWORD || '').trim()) && Boolean(String(process.env.SYNTH_WORKSPACE_ID || '').trim());
}

// Next 15 reads cookies asynchronously. Await them, so the owner check never logs a warning.
export async function isAdmin(request) {
  if (!ownerConfigured()) return false;
  let cookieValue = '';
  if (request && typeof request.headers?.get === 'function') {
    const header = request.headers.get('cookie') || '';
    for (const part of String(header).split(';')) {
      const index = part.indexOf('=');
      if (index < 0) continue;
      if (part.slice(0, index).trim() !== 'synthai_admin') continue;
      cookieValue = part.slice(index + 1).trim();
      break;
    }
  } else {
    try {
      const store = await cookies();
      cookieValue = store.get('synthai_admin')?.value || '';
    } catch {
      return false;
    }
  }
  const a = Buffer.from(cookieValue);
  const b = Buffer.from(adminToken());
  // Constant-time comparison. Different lengths are rejected without leaking timing beyond the length check.
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
