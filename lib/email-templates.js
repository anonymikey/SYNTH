// Plain, deliverable HTML for SYNTH's transactional email. Inline styles only; no external assets.
import { siteUrl } from './email.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function frame({ preheader, heading, paragraphs = [], button, footnote, token }) {
  const body = paragraphs.map((paragraph) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#28304a">${paragraph}</p>`).join('');
  const cta = button
    ? `<p style="margin:24px 0 8px"><a href="${esc(button.href)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#3b6fe0;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none">${esc(button.label)}</a></p>`
    : '';
  const unsub = token
    ? `<p style="margin:0;font-size:12px;line-height:1.6;color:#6b7591">You can <a href="${esc(`${siteUrl()}/unsubscribe?token=${token}`)}" style="color:#3b6fe0">unsubscribe</a> at any time.</p>`
    : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f3f5fb;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader || heading)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;border-collapse:collapse;background:#ffffff;border:1px solid #e2e7f2;border-radius:16px">
<tr><td style="padding:26px 28px 8px">
<div style="font-size:12px;font-weight:700;letter-spacing:.16em;color:#3b6fe0;text-transform:uppercase">SYNTH</div>
<h1 style="margin:8px 0 18px;font-size:22px;line-height:1.3;color:#111a33">${esc(heading)}</h1>
${body}${cta}
</td></tr>
<tr><td style="padding:8px 28px 26px;border-top:1px solid #eef1f8">
${footnote ? `<p style="margin:16px 0 10px;font-size:12px;line-height:1.6;color:#6b7591">${esc(footnote)}</p>` : ''}
${unsub}
</td></tr></table></td></tr></table></body></html>`;
}

const STATE_COPY = {
  operational: { heading: 'SYNTH is back to normal', line: 'Recent routed requests are responding normally again.' },
  degraded: { heading: 'SYNTH is seeing degraded performance', line: 'Some recent requests needed a fallback route or failed. Responses may be slower than usual.' },
  outage: { heading: 'SYNTH is reporting an outage', line: 'Recent routed requests are failing repeatedly. We are working on it.' },
};

export function statusEmail({ state, previous, services = [], token }) {
  const copy = STATE_COPY[state] || STATE_COPY.degraded;
  const list = services.map((service) => `${service.label}: ${service.state}`).join(' · ');
  const heading = `${copy.heading}`;
  return {
    subject: state === 'operational' ? 'SYNTH status: resolved' : `SYNTH status: ${state === 'outage' ? 'outage' : 'degraded performance'}`,
    html: frame({
      preheader: copy.line,
      heading,
      paragraphs: [esc(copy.line), previous ? `Previous observed state: <strong>${esc(previous)}</strong>.` : '', list ? esc(list) : ''],
      button: { href: `${siteUrl()}/status`, label: 'View live status' },
      footnote: 'Status is based on Observed SYNTH request routing, not synthetic probes, and is not an SLA. You are receiving this because you subscribed to status updates.',
      token,
    }),
    text: `${copy.heading}\n\n${copy.line}\n${previous ? `Previous state: ${previous}\n` : ''}${list ? `${list}\n` : ''}\nLive status: ${siteUrl()}/status\n\nUnsubscribe: ${siteUrl()}/unsubscribe?token=${token}`,
  };
}

export function updateEmail(update, { token, origin } = {}) {
  const href = `${origin || siteUrl()}/dev-updates/${update.slug}`;
  const paragraphs = [update.summary, ...(update.content || []).slice(0, 3)].filter(Boolean).map(esc);
  return {
    subject: `${update.title} · SYNTH Dev updates`,
    html: frame({
      preheader: update.summary,
      heading: update.title,
      paragraphs,
      button: { href, label: 'Read the full update' },
      footnote: `Published ${update.date}. You are receiving this because you subscribed to SYNTH Dev updates.`,
      token,
    }),
    text: `${update.title}\n\n${[update.summary, ...(update.content || []).slice(0, 3)].join('\n\n')}\n\nRead more: ${href}\n\nUnsubscribe: ${siteUrl()}/unsubscribe?token=${token}`,
  };
}

export function announcementEmail({ subject, message, token }) {
  const paragraphs = String(message || '').split(/\n{2,}/).map((part) => esc(part).replace(/\n/g, '<br>')).filter(Boolean);
  return {
    subject,
    html: frame({
      preheader: String(message || '').slice(0, 120),
      heading: subject,
      paragraphs,
      button: { href: siteUrl(), label: 'Open SYNTH' },
      footnote: 'You are receiving this because you subscribed to SYNTH updates.',
      token,
    }),
    text: `${subject}\n\n${message}\n\nOpen SYNTH: ${siteUrl()}\n\nUnsubscribe: ${siteUrl()}/unsubscribe?token=${token}`,
  };
}

export function contactEmail({ name, email, subject, message }) {
  return {
    subject: `[SYNTH contact] ${subject}`,
    html: frame({
      preheader: `${name} <${email}>`,
      heading: 'New contact message',
      paragraphs: [
        `<strong>From:</strong> ${esc(name)} &lt;${esc(email)}&gt;`,
        `<strong>Subject:</strong> ${esc(subject)}`,
        `<strong>Message</strong><br>${esc(message).replace(/\n/g, '<br>')}`,
      ],
      footnote: 'Reply to this email to answer the sender directly.',
    }),
    text: `From: ${name} <${email}>\nSubject: ${subject}\n\n${message}`,
  };
}
