import { listJSON } from '../../../../lib/db';
import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
import { aggregateStatus } from '../../../../lib/status';
import { maybeNotifyStatus } from '../../../../lib/status-notify';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Optional scheduled check for outage/resolution emails. The public status route queues the same
// transition check after its response, so this route is only needed on plans that allow schedules.
export async function GET(req) {
  const __maint = await maintenanceApiBlock('/api/cron/status', req ?? null);
  if (__maint) return __maint;
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return new Response('Unauthorized', { status: 401 });
  const entries = await listJSON('spark', 500, { timeoutMs: 1500, throwOnError: true }).catch(() => null);
  if (!entries) return Response.json({ error: 'status_unavailable' }, { status: 503 });
  return Response.json(await maybeNotifyStatus(aggregateStatus(entries)));
}
