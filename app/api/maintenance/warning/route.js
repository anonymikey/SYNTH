import { loadStoredSetting, upcomingStart, forceOff } from '../../../../lib/maintenance.js';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  let warning = null;
  try {
    const setting = await loadStoredSetting();
    if (!forceOff()) warning = upcomingStart(setting, Date.now());
  } catch {}
  return Response.json(
    { warning: warning ? { startsAt: warning.startsAt, warnMinutes: warning.warnMinutes } : null },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
