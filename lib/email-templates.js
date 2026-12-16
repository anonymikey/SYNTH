// Branded HTML for SYNTH's transactional email. Layout and colours are inline styles so every client
// renders them; the small <style> block only adds motion, so a client that drops it (or a reader with
// reduced motion) still sees the whole message.
import { siteUrl } from './email.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

const C = {
  page: '#050914',
  card: '#0c1424',
  edge: '#1b2b47',
  ink: '#eef3ff',
  body: '#c2d0e8',
  muted: '#8fa1c2',
  link: '#7fb0ff',
  onAccent: '#04101f',
  blue: '#4f7cff',
  cyan: '#22d3ee',
  violet: '#a855f7',
  mint: '#42e8b0',
  amber: '#ffcf6b',
  rose: '#ff8ea2',
};

const FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const GRADIENT = `linear-gradient(115deg,${C.blue} 0%,${C.cyan} 48%,${C.violet} 100%)`;

// No animation-fill-mode anywhere: an element is visible by default and only animates while the
// client runs the keyframes, so a stripped <style> block can never leave content invisible.
const MOTION = `<style>
@keyframes synthRise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
@keyframes synthSheen{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes synthPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.5);opacity:.4}}
.synth-rise{animation:synthRise .8s cubic-bezier(.2,.75,.25,1)}
.synth-sheen{background-size:240% 240%;animation:synthSheen 9s ease-in-out infinite}
.synth-pulse{animation:synthPulse 2.6s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.synth-rise,.synth-sheen,.synth-pulse{animation:none!important}}
@media (max-width:520px){.synth-pad{padding-left:20px!important;padding-right:20px!important}.synth-h1{font-size:23px!important}}
</style>`;

const paragraph = (html) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:${C.body}">${html}</p>`;

function ctaButton({ href, label }) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 4px"><tr>
<td style="border-radius:12px;background:${C.blue};background-image:${GRADIENT}" class="synth-sheen">
<a href="${esc(href)}" style="display:inline-block;padding:14px 26px;border-radius:12px;font:700 15px/1 ${FONT};color:${C.onAccent};text-decoration:none">${esc(label)} &rarr;</a>
</td></tr></table>`;
}

// A quoted block: a coloured spine instead of a bordered box, which survives more clients.
const panel = (html, accent = C.cyan) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px"><tr>
<td style="border-left:3px solid ${accent};padding:3px 0 3px 14px;font-size:14px;line-height:1.7;color:${C.body}">${html}</td>
</tr></table>`;

const chips = (labels = [], accent = C.cyan) => (labels.length
  ? `<p style="margin:0 0 18px;font:600 11px/1.9 ${FONT};letter-spacing:.08em;text-transform:uppercase;color:${accent}">${labels.map(esc).join(' &nbsp;·&nbsp; ')}</p>`
  : '');

function shell({ preheader, eyebrow, heading, accent = C.cyan, badge = '', blocks = '', cta, footnote = '', token }) {
  const unsub = token
    ? ` · <a href="${esc(`${siteUrl()}/unsubscribe?token=${token}`)}" style="color:${C.muted};text-decoration:underline">Unsubscribe</a>`
    : '';
  const pill = badge
    ? `<div class="synth-rise" style="margin:0 0 14px"><span class="synth-pulse" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${accent};vertical-align:middle"></span><span style="margin-left:9px;font:700 11px/1 ${FONT};letter-spacing:.14em;text-transform:uppercase;color:${accent};vertical-align:middle">${esc(badge)}</span></div>`
    : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>${esc(heading)}</title>${MOTION}</head>
<body style="margin:0;padding:28px 12px;background:${C.page};font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(preheader || heading)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-collapse:separate;background:${C.card};border:1px solid ${C.edge};border-radius:18px;overflow:hidden">
<tr><td class="synth-sheen" style="height:6px;line-height:6px;font-size:0;background:${C.blue};background-image:${GRADIENT};border-radius:18px 18px 0 0">&nbsp;</td></tr>
<tr><td class="synth-pad" style="padding:26px 32px 0">
<div class="synth-rise" style="font:700 11px/1 ${FONT};letter-spacing:.22em;text-transform:uppercase;color:${C.link}">${esc(eyebrow)}</div>
${pill}
<h1 class="synth-rise synth-h1" style="margin:10px 0 18px;font:700 26px/1.28 ${FONT};color:${C.ink}">${esc(heading)}</h1>
</td></tr>
<tr><td class="synth-pad" style="padding:0 32px">
<div class="synth-rise">${blocks}${cta ? ctaButton(cta) : ''}</div>
</td></tr>
<tr><td class="synth-pad" style="padding:6px 32px 26px">
<div style="margin-top:22px;padding-top:16px;border-top:1px solid ${C.edge};font:400 12px/1.7 ${FONT};color:${C.muted}">
${footnote ? `<p style="margin:0 0 10px">${footnote}</p>` : ''}
<p style="margin:0"><span style="font-weight:700;letter-spacing:.14em;color:${C.ink}">SYNTH</span> · <a href="${esc(siteUrl())}" style="color:${C.link};text-decoration:none">${esc(siteUrl().replace(/^https?:\/\//, ''))}</a>${unsub}</p>
</div>
</td></tr></table></td></tr></table></body></html>`;
}

const STATE_COPY = {
  operational: { heading: 'SYNTH is back to normal', line: 'Recent routed requests are responding normally again.', accent: C.mint, badge: 'Resolved' },
  degraded: { heading: 'SYNTH is seeing degraded performance', line: 'Some recent requests needed a fallback route or failed. Responses may be slower than usual.', accent: C.amber, badge: 'Degraded' },
  outage: { heading: 'SYNTH is reporting an outage', line: 'Recent routed requests are failing repeatedly. We are working on it.', accent: C.rose, badge: 'Outage' },
};

export function statusEmail({ state, previous, services = [], token }) {
  const copy = STATE_COPY[state] || STATE_COPY.degraded;
  const list = services.map((service) => `${service.label}: ${service.state}`).join(' · ');
  const serviceRows = services
    .map((service) => panel(`${esc(service.label)} · ${esc(service.state)}`, copy.accent))
    .join('');
  return {
    subject: state === 'operational' ? 'SYNTH status: resolved' : `SYNTH status: ${state === 'outage' ? 'outage' : 'degraded performance'}`,
    html: shell({
      preheader: copy.line,
      eyebrow: 'SYNTH status',
      heading: copy.heading,
      accent: copy.accent,
      badge: copy.badge,
      blocks: [
        paragraph(esc(copy.line)),
        previous ? paragraph(`Previous observed state: <strong>${esc(previous)}</strong>.`) : '',
        serviceRows,
      ].join(''),
      cta: { href: `${siteUrl()}/status`, label: 'View live status' },
      footnote: 'Status is based on observed SYNTH request routing, not synthetic probes, and is not an SLA. You are receiving this because you subscribed to status updates.',
      token,
    }),
    text: `${copy.heading}\n\n${copy.line}\n${previous ? `Previous state: ${previous}\n` : ''}${list ? `${list}\n` : ''}\nLive status: ${siteUrl()}/status\n\nUnsubscribe: ${siteUrl()}/unsubscribe?token=${token}`,
  };
}

export function updateEmail(update, { token, origin } = {}) {
  const href = `${origin || siteUrl()}/dev-updates/${update.slug}`;
  const lines = [update.summary, ...(update.content || []).slice(0, 3)].filter(Boolean);
  const blocks = [
    lines[0] ? paragraph(esc(lines[0])) : '',
    chips((update.tags || []).slice(0, 3), C.cyan),
    ...lines.slice(1).map((line, index) => panel(esc(line), index % 2 ? C.violet : C.cyan)),
  ].join('');
  return {
    subject: `${update.title} · SYNTH Dev updates`,
    html: shell({
      preheader: update.summary,
      eyebrow: 'SYNTH · Dev update',
      heading: update.title,
      accent: C.cyan,
      badge: 'New',
      blocks,
      cta: { href, label: 'Read the full update' },
      footnote: `Published ${update.date}. You are receiving this because you subscribed to SYNTH Dev updates.`,
      token,
    }),
    text: `${update.title}\n\n${lines.join('\n\n')}\n\nRead more: ${href}\n\nUnsubscribe: ${siteUrl()}/unsubscribe?token=${token}`,
  };
}

export function announcementEmail({ subject, message, token }) {
  const paragraphs = String(message || '').split(/\n{2,}/).map((part) => esc(part).replace(/\n/g, '<br>')).filter(Boolean);
  return {
    subject,
    html: shell({
      preheader: String(message || '').slice(0, 120),
      eyebrow: 'SYNTH · Update',
      heading: subject,
      accent: C.violet,
      blocks: paragraphs.map((part) => paragraph(`<span style="color:${C.ink}">${part}</span>`)).join(''),
      cta: { href: siteUrl(), label: 'Open SYNTH' },
      footnote: 'You are receiving this because you subscribed to SYNTH updates.',
      token,
    }),
    text: `${subject}\n\n${message}\n\nOpen SYNTH: ${siteUrl()}\n\nUnsubscribe: ${siteUrl()}/unsubscribe?token=${token}`,
  };
}

export function accountDeletionWarningEmail({ idleDays, deletionDate, siteUrl: site, subject, body, email }) {
  const url = site || siteUrl();
  const placeholders = {
    idleDays: String(idleDays ?? ''),
    deletionDate: String(deletionDate ?? ''),
    siteUrl: String(url ?? ''),
    email: String(email ?? ''),
  };
  const render = (template) => String(template || '').replace(/\{(idleDays|deletionDate|siteUrl|email)\}/g, (_, key) => placeholders[key]);
  const finalSubject = render(subject || 'Your SYNTH account will be deleted soon');
  const finalBody = render(body || '');
  const paragraphs = String(finalBody || '').split(/\n{2,}/).map((part) => esc(part).replace(/\n/g, '<br>')).filter(Boolean);
  return {
    subject: finalSubject,
    html: shell({
      preheader: String(finalBody || '').slice(0, 120),
      eyebrow: 'SYNTH · Account',
      heading: finalSubject,
      accent: C.rose,
      badge: 'Action needed',
      blocks: paragraphs.map((part) => paragraph(`<span style="color:${C.ink}">${part}</span>`)).join(''),
      cta: { href: url, label: 'Open SYNTH and sign in' },
      footnote: 'You are receiving this because your SYNTH account has been inactive. Sign in to keep your account and saved data.',
    }),
    text: `${finalSubject}\n\n${finalBody}\n\nOpen SYNTH: ${url}`,
  };
}

export function contactEmail({ name, email, subject, message }) {
  return {
    subject: `[SYNTH contact] ${subject}`,
    html: shell({
      preheader: `${name} <${email}>`,
      eyebrow: 'SYNTH · Contact',
      heading: 'New contact message',
      accent: C.cyan,
      blocks: [
        paragraph(`<strong style="color:${C.ink}">From:</strong> ${esc(name)} &lt;${esc(email)}&gt;`),
        paragraph(`<strong style="color:${C.ink}">Subject:</strong> ${esc(subject)}`),
        panel(esc(message).replace(/\n/g, '<br>'), C.cyan),
      ].join(''),
      footnote: 'Reply to this email to answer the sender directly.',
    }),
    text: `From: ${name} <${email}>\nSubject: ${subject}\n\n${message}`,
  };
}
