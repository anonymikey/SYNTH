import { getAdminSettings } from './admin-settings.js';
import { emailConfigured, sendEmail, siteUrl } from './email.js';
import { accountDeletionWarningEmail } from './email-templates.js';

// Inline anon client to avoid circular imports.
async function client() {
  const { createClient } = await import('@supabase/supabase-js');
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  if (!/^https:\/\/[^\\s/]+$/.test(url) || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function listProfiles() {
  const c = await client();
  if (!c) return [];
  const { data, error } = await c.rpc('admin_list_profiles');
  if (error) return [];
  return Array.isArray(data) ? data : [];
}

async function updateSchedule(id, warnedAt, scheduledAt) {
  const c = await client();
  if (!c) return;
  await c.rpc('admin_set_profile_schedule', { target: id, p_warned_at: warnedAt, p_scheduled: scheduledAt });
}

async function deleteUser(id) {
  const c = await client();
  if (!c) return { ok: false };
  const { error } = await c.rpc('admin_delete_user', { target: id });
  return { ok: !error };
}

function daysMs(days) { return Number(days) * 24 * 60 * 60 * 1000; }

export async function runIdleAccountCheck() {
  const settings = await getAdminSettings();
  const profiles = await listProfiles();
  const now = Date.now();
  const idleCutoff = now - daysMs(settings.idleDays);
  const graceMs = daysMs(settings.warningGraceDays);
  let warned = 0, deleted = 0, skipped = 0;
  for (const p of profiles) {
    const last = p.last_active_at ? new Date(p.last_active_at).getTime() : (p.created_at ? new Date(p.created_at).getTime() : now);
    if (p.scheduled_deletion_at && new Date(p.scheduled_deletion_at).getTime() <= now) {
      const r = await deleteUser(p.id);
      if (r.ok) deleted++; else skipped++;
      continue;
    }
    if (!p.warned_at && last <= idleCutoff) {
      if (!p.email) { skipped++; continue; }
      const deletionDate = new Date(now + graceMs);
      const mail = accountDeletionWarningEmail({
        idleDays: settings.idleDays,
        deletionDate: deletionDate.toLocaleDateString(),
        siteUrl: siteUrl(),
        subject: settings.idleEmailSubject,
        body: settings.idleEmailBody,
        email: p.email,
      });
      if (emailConfigured()) {
        await sendEmail({ to: p.email, subject: mail.subject, html: mail.html, text: mail.text });
      }
      await updateSchedule(p.id, new Date(now).toISOString(), deletionDate.toISOString());
      warned++;
      continue;
    }
    if (p.warned_at && last > idleCutoff) {
      await updateSchedule(p.id, null, null);
    }
  }
  return { ok: true, warned, deleted, skipped, total: profiles.length };
}
