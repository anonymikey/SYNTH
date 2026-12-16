import { maintenanceApiBlock } from '../../../../lib/maintenance';
import { PLUGIN_SOURCE } from '../../../../lib/plugin-catalog';
import { loadMarketplace } from '../../../../lib/plugin-marketplace';
import { allowSkillRequest } from '../../../../lib/skills-rate';
import { skillOwners } from '../../../../lib/skills-identity';

export const dynamic = 'force-dynamic';

// The real Claude plugin directory, as the Plugins panel shows it.
export async function GET(request) {
  const __maint = await maintenanceApiBlock('/api/plugins/catalog', request ?? null);
  if (__maint) return __maint;
  try {
    const url = new URL(request.url);
    const force = url.searchParams.get('refresh') === '1';
    const gate = await allowSkillRequest(skillOwners(request).user, 'read');
    if (!gate.ok) {
      return Response.json({ ok: false, error: 'Too many requests. Wait a minute and try again.' }, { status: 429, headers: { 'Retry-After': String(gate.retryAfter) } });
    }
    const result = await loadMarketplace({ force });
    return Response.json({
      ok: true,
      source: PLUGIN_SOURCE,
      updatedAt: result.at,
      live: result.live,
      error: result.error,
      entries: result.entries,
    });
  } catch {
    return Response.json({ ok: false, error: 'The plugin directory could not be loaded. Try again.' }, { status: 500 });
  }
}
