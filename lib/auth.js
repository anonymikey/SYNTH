import crypto from 'crypto';
import { cookies } from 'next/headers';
export const adminToken = () => crypto.createHmac('sha256', process.env.ADMIN_PASSWORD || '').update('synthai-admin').digest('hex');
// Next 15 reads cookies asynchronously. Await them, so the owner check never logs a warning.
export async function isAdmin() {
  if (!process.env.ADMIN_PASSWORD) return false;
  const store = await cookies();
  const a = Buffer.from(store.get('synthai_admin')?.value || ''), b = Buffer.from(adminToken());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
