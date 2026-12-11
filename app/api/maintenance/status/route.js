import { loadStoredSetting, publicPayload } from '../../../../lib/maintenance.js';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  let payload;
  try {
    payload = publicPayload(await loadStoredSetting());
  } catch {
    payload = publicPayload(null);
  }
  return Response.json(payload, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
