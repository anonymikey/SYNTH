import { getMeta } from '../../../../lib/db';
import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
import { DEFAULT_NOTIFICATION_SOUND_DEFAULTS, normalizeNotificationSoundDefaults } from '../../../../lib/notifications';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const __maint = await maintenanceApiBlock('/api/notifications/defaults', null);
  if (__maint) return __maint;
  try {
    const saved = await getMeta('notificationSounds');
    return Response.json(normalizeNotificationSoundDefaults(saved), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return Response.json(DEFAULT_NOTIFICATION_SOUND_DEFAULTS, {
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
