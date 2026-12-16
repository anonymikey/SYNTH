import { isAdmin } from '../../../../lib/auth.js';
import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
import { createSupabaseRouteClient } from '../../../../lib/supabase/server.js';
import { getAdminSettings, setAdminSettings } from '../../../../lib/admin-settings.js';
import { runIdleAccountCheck } from '../../../../lib/idle-accounts.js';
import { emailConfigured, sendEmail } from '../../../../lib/email.js';
import { accountDeletionWarningEmail } from '../../../../lib/email-templates.js';
import { siteUrl } from '../../../../lib/email.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function daysMs(days) { return Number(days) * 24 * 60 * 60 * 1000; }

async function supabase() {
  return createSupabaseRouteClient(new Request('http://local'))?.supabase || null;
}

// Use a server client built from cookies is not available here (no request in cron).
// Fall back to an anon client using env config.
async function anonClient() {
  const { createClient } = await import('@supabase/supabase-js');
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  if (!/^https:\/\/[^\\s/]+$/.test(url) || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

async function listProfiles() {
  const client = await anonClient();
  if (!client) return [];
  const { data, error } = await client.rpc('admin_list_profiles');
  if (error) return [];
  return Array.isArray(data) ? data : [];
}

async function updateSchedule(id, warnedAt, scheduledAt) {
  const client = await anonClient();
  if (!client) return;
  await client.rpc('admin_set_profile_schedule', { target: id, p_warned_at: warnedAt, p_scheduled: scheduledAt });
}

async function deleteUser(id) {
  const client = await anonClient();
  if (!client) return { ok: false, error: 'supabase_unavailable' };
  const { error } = await client.rpc('admin_delete_user', { target: id });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

function computeStats(profiles) {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const active7 = profiles.filter((p) => p.last_active_at && (now - new Date(p.last_active_at).getTime()) <= 7 * day).length;
  const active30 = profiles.filter((p) => p.last_active_at && (now - new Date(p.last_active_at).getTime()) <= 30 * day).length;
  const usedAgent = profiles.filter((p) => (p.chat_count || 0) > 0 || (p.build_count || 0) > 0).length;
  const neverUsed = profiles.filter((p) => !(p.chat_count || 0) && !(p.build_count || 0)).length;
  const pendingDeletion = profiles.filter((p) => p.scheduled_deletion_at).length;
  const warned = profiles.filter((p) => p.warned_at && !p.scheduled_deletion_at).length;
  return { total: profiles.length, active7, active30, usedAgent, neverUsed, pendingDeletion, warned };
}

export async function GET(request) {
  const blocked = await maintenanceApiBlock('/api/admin/accounts', request ?? null);
  if (blocked) return blocked;
  if (!(await isAdmin(request))) return Response.json({ error: 'auth' }, { status: 401 });
  const [profiles, settings] = await Promise.all([listProfiles(), getAdminSettings()]);
  const stats = computeStats(profiles);
  return Response.json({
    configured: Boolean(await anonClient()),
    stats,
    settings,
    profiles: profiles.slice(0, 200).map((p) => ({
      id: p.id,
      email: p.email,
      created_at: p.created_at,
      last_active_at: p.last_active_at,
      chat_count: p.chat_count || 0,
      build_count: p.build_count || 0,
      interactions_count: p.interactions_count || 0,
      last_mode: p.last_mode,
      warned_at: p.warned_at,
      scheduled_deletion_at: p.scheduled_deletion_at,
    })),
  });
}

export async function POST(request) {
  const blocked = await maintenanceApiBlock('/api/admin/accounts', request ?? null);
  if (blocked) return blocked;
  if (!(await isAdmin(request))) return Response.json({ error: 'auth' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const action = body.action;

  if (action === 'save-settings') {
    const settings = await setAdminSettings(body.settings || {});
    return Response.json({ ok: true, settings });
  }

  if (action === 'delete-user') {
    const id = String(body.id || '').trim();
    if (!id) return Response.json({ error: 'Missing user id.' }, { status: 400 });
    const result = await deleteUser(id);
    if (!result.ok) return Response.json({ error: result.error || 'Could not delete user.' }, { status: 500 });
    return Response.json({ ok: true });
  }

  if (action === 'send-test-warning') {
    if (!emailConfigured()) return Response.json({ error: 'Email is not configured.' }, { status: 503 });
    const to = String(body.to || '').trim();
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(to)) return Response.json({ error: 'Enter a valid email address.' }, { status: 400 });
    const settings = await getAdminSettings();
    const deletionDate = new Date(Date.now() + daysMs(settings.warningGraceDays)).toLocaleDateString();
    const mail = accountDeletionWarningEmail({
      idleDays: settings.idleDays,
      deletionDate,
      siteUrl: siteUrl(),
      subject: settings.idleEmailSubject,
      body: settings.idleEmailBody,
      email: to,
    });
    const result = await sendEmail({ to, subject: mail.subject, html: mail.html, text: mail.text });
    return Response.json({ ok: result.ok, ...(result.ok ? {} : { error: result.error }) });
  }

  if (action === 'run-idle-check') {
    const result = await runIdleAccountCheck();
    return Response.json(result);
  }

  return Response.json({ error: 'Unknown action.' }, { status: 400 });
}
