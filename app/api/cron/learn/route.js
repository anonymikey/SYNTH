import { runLearning } from '../../../../lib/learn';
import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
export const maxDuration = 60;
export async function GET(req) {
  const __maint = await maintenanceApiBlock('/api/cron/learn', req ?? null);
  if (__maint) return __maint;
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return new Response('Unauthorized', { status: 401 });
  const result = await runLearning();
  return Response.json(result, { status: result?.busy ? 409 : result?.error ? 503 : 200 });
}
