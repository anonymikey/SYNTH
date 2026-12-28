import { isAdmin } from '../../../lib/auth.js';
import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { rankedModels } from '../../../lib/models.js';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Admin only: the model lineup is never exposed to visitors.
export async function GET(request) {
  const __maint = await maintenanceApiBlock('/api/models', request ?? null);
  if (__maint) return __maint;
  if (!(await isAdmin(request))) return Response.json({ error: 'auth' }, { status: 401 });
  return Response.json({ models: await rankedModels() });
}
