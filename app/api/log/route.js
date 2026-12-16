import { addEvent } from '../../../lib/db.js';
import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { rating } from '../../../lib/core.js';

const clean = (s, n) => String(s || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\d{7,}/g, '[number]').slice(0, n);
export async function POST(req) {
  const __maint = await maintenanceApiBlock('/api/log', req ?? null);
  if (__maint) return __maint;
  try {
    const b = await req.json();
    if (!['chat', 'build'].includes(b.mode)) return Response.json({ error: 'bad mode' }, { status: 400 });
    const tid = typeof b.tid === 'string' ? b.tid.slice(0, 40) : '';
    const conversationId = typeof b.conversationId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(b.conversationId) ? b.conversationId : '';
    const regeneratedFrom = typeof b.regeneratedFrom === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(b.regeneratedFrom) ? b.regeneratedFrom : '';
    const id = await addEvent({ mode: b.mode, prompt: clean(b.prompt, 500), reply: clean(b.reply, 600), model: String(b.model || '').slice(0, 80), fb: b.error ? -1 : 0, error: !!b.error, excludeFromLearning: b.excludeFromLearning === true, ...(tid ? { tid } : {}), ...(conversationId ? { conversationId } : {}), ...(regeneratedFrom ? { regeneratedFrom } : {}) });
    if (b.error && tid) await rating(tid, 0, -1); // an error or formatting slip counts against the model that produced it
    // Track the signed-in user's activity for idle-account detection and admin analytics.
    try {
      const { createSupabaseRouteClient } = await import('../../../lib/supabase/server.js');
      const route = createSupabaseRouteClient(req);
      if (route) {
        const { data } = await route.supabase.auth.getUser();
        if (data?.user) await route.supabase.rpc('touch_profile', { p_mode: b.mode });
      }
    } catch {}
    return Response.json({ id });
  } catch { return Response.json({ id: null }); }
}
