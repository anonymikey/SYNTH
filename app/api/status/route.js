import { after } from 'next/server';
import { listJSON, persistent } from '../../../lib/db.js';
import { aggregateStatus } from '../../../lib/status.js';
import { maybeNotifyStatus } from '../../../lib/status-notify.js';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';
// Status email runs after the response, so the function is kept alive for it rather than the request.
export const maxDuration = 60;

const PUBLIC_HEADERS = {
  'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=20',
};
const UNAVAILABLE_HEADERS = { 'Cache-Control': 'no-store, max-age=0', Pragma: 'no-cache' };

export async function GET() {
  if (!persistent) return Response.json({ error: 'status_unavailable' }, { status: 503, headers: UNAVAILABLE_HEADERS });
  try {
    const entries = await listJSON('spark', 500, { timeoutMs: 750, throwOnError: true });
    const snapshot = aggregateStatus(entries);
    // Deferred: outage/resolution email is queued to run after this response is sent, so page
    // refreshes and polls never wait on Resend. The cron route does the same check synchronously.
    after(() => maybeNotifyStatus(snapshot));
    return Response.json(snapshot, { headers: PUBLIC_HEADERS });
  } catch {
    return Response.json({ error: 'status_unavailable' }, { status: 503, headers: UNAVAILABLE_HEADERS });
  }
}
