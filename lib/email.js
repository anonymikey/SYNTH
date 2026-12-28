// Transactional email through Resend's REST API (https://resend.com/docs/api-reference/emails/send-email).
// Server-only: never import this module from a client component, and never expose RESEND_API_KEY.
const ENDPOINT = 'https://api.resend.com/emails';
const TIMEOUT_MS = 8000;
const CHUNK = 50;

// The site is served from synth.anonymiketech.space; Resend sends from the verified subdomain
// mail.synth.anonymiketech.space. Links always point at the site, never at the mail subdomain.
export const DEFAULT_SITE_ORIGIN = 'https://synth.anonymiketech.space';
export const DEFAULT_FROM = 'SYNTH <hello@mail.synth.anonymiketech.space>';
// Dev update mail is signed by name; status, announcement and contact mail keep the SYNTH name.
export const DEFAULT_UPDATE_FROM = 'Mike From SYNTH <hello@mail.synth.anonymiketech.space>';

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY);
export const fromAddress = () => (process.env.RESEND_FROM || DEFAULT_FROM).trim();
export const updateFrom = () => (process.env.RESEND_UPDATE_FROM || DEFAULT_UPDATE_FROM).trim();
export const contactInbox = () => (process.env.CONTACT_INBOX || '').trim() || 'anonymiketech@gmail.com';

// Absolute links are required in email. Prefer an explicit origin, then Vercel's own production URL.
export function siteUrl() {
  const explicit = (process.env.SYNTH_SITE_URL || '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercel = (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || '').trim();
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  return DEFAULT_SITE_ORIGIN;
}

async function post(payload) {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || data?.error || `Resend rejected the message (HTTP ${response.status}).`);
  return data;
}

export async function sendEmail({ to, subject, html, text, replyTo, from } = {}) {
  if (!emailConfigured()) return { ok: false, error: 'email_not_configured' };
  const recipients = (Array.isArray(to) ? to : [to]).map((value) => String(value || '').trim()).filter(Boolean);
  if (!recipients.length) return { ok: false, error: 'no_recipients' };
  if (!subject || !(html || text)) return { ok: false, error: 'empty_message' };
  let lastError = '';
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const result = await post({
        from: from || fromAddress(),
        to: recipients.slice(0, CHUNK),
        subject: String(subject).slice(0, 200),
        ...(html ? { html } : {}),
        ...(text ? { text } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
      });
      return { ok: true, id: result?.id || null, sent: Math.min(recipients.length, CHUNK), attempts: attempt };
    } catch (error) {
      lastError = String(error?.message || error).slice(0, 300);
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
    }
  }
  return { ok: false, error: lastError, attempts: 3 };

}

// Send one message to many people. Each recipient gets their own request so nobody sees another
// subscriber's address. Bounded so a large list cannot exhaust the function's time budget.
export async function sendBulk({ recipients = [], subject, build, limit = 300, from } = {}) {
  if (!emailConfigured()) return { ok: false, error: 'email_not_configured', sent: 0, failed: 0 };
  const people = recipients.filter((person) => person?.email).slice(0, limit);
  if (!people.length) return { ok: true, sent: 0, failed: 0, total: 0 };
  let sent = 0;
  let failed = 0;
  let attempts = 0;
  let lastError = '';
  for (let i = 0; i < people.length; i += 4) {
    const batch = people.slice(i, i + 4);
    const results = await Promise.all(batch.map((person) => {
      const message = typeof build === 'function' ? build(person) : { html: build?.html, text: build?.text, subject };
      return sendEmail({ to: person.email, subject: message.subject || subject, html: message.html, text: message.text, from: message.from || from });
    }));
    for (const result of results) {
      attempts += Number(result.attempts || 1);
      if (result.ok) sent++;
      else { failed++; lastError = result.error || lastError; }
    }
  }
  return { ok: failed === 0, sent, failed, total: people.length, attempts, ...(lastError ? { error: lastError } : {}) };
}
