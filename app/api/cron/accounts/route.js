import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
import { runIdleAccountCheck } from '../../../../lib/idle-accounts.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req) {
  const __maint = await maintenanceApiBlock('/api/cron/accounts', req ?? null);
  if (__maint) return __maint;
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return new Response('Unauthorized', { status: 401 });
  const result = await runIdleAccountCheck();
  return Response.json(result, { status: result?.ok ? 200 : 500 });
}
