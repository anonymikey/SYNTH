// Pure maintenance logic with no imports, so middleware (edge) and Node
// routes share one implementation. Owner text is stored as plain text;
// React escapes it on display and the middleware page escapes it in HTML.

export const MAINTENANCE_STORE_KEY = 'maintenance';
export const STORE_VERSION = 1;
export const CACHE_MS = 5_000;
export const MAX_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export const ACCENTS = Object.freeze({
  indigo: Object.freeze({ id: 'indigo', label: 'Indigo', value: '#818cf8' }),
  violet: Object.freeze({ id: 'violet', label: 'Violet', value: '#a78bfa' }),
  teal: Object.freeze({ id: 'teal', label: 'Teal', value: '#2dd4bf' }),
  amber: Object.freeze({ id: 'amber', label: 'Amber', value: '#fbbf24' }),
  rose: Object.freeze({ id: 'rose', label: 'Rose', value: '#fb7185' }),
});

export const ANIMATIONS = Object.freeze([
  Object.freeze({ id: 'orbit', label: 'Orbit' }),
  Object.freeze({ id: 'pulse', label: 'Pulse' }),
  Object.freeze({ id: 'drift', label: 'Drift' }),
  Object.freeze({ id: 'minimal', label: 'Minimal' }),
]);

export const TEMPLATES = Object.freeze([
  Object.freeze({
    id: 'planned',
    label: 'Planned update',
    title: "We're updating SYNTH",
    message: "We're making a planned update.\n\nYour work is safe. We'll be back soon.",
  }),
  Object.freeze({
    id: 'urgent',
    label: 'Urgent fix',
    title: 'Quick fix in progress',
    message: "We found a problem and we're fixing it now.\n\nSorry for the wait.",
  }),
  Object.freeze({
    id: 'break',
    label: 'Short break',
    title: 'Back in a moment',
    message: 'SYNTH is taking a short break.\n\nSee you soon.',
  }),
]);

export const DEFAULT_SETTING = Object.freeze({
  version: STORE_VERSION,
  mode: 'off',
  startsAt: null,
  endsAt: null,
  title: "We'll be right back",
  message: "SYNTH is being updated.\n\nWe'll be back shortly.",
  contact: '',
  showEndsAt: true,
  accent: 'indigo',
  animation: 'orbit',
  warnMinutes: 15,
  updatedAt: 0,
});

// One small, tested allow-list. A prefix entry matches itself, that path with
// a slash, or a longer path only when the entry ends in '/'. '/api/admin'
// must not match '/api/administrator', so segments are compared whole.
export const ALLOW_PREFIXES = Object.freeze([
  '/api/admin', // admin login + admin routes: the owner can always sign in and switch it off
  '/api/maintenance/status', // public status endpoint checked by the maintenance page
  '/api/maintenance/warning', // public upcoming-start warning for the in-platform banner
  '/api/status', // health check
  '/api/connections/callback', // OAuth callback already in progress
  '/api/integrations/github/callback', // OAuth callback already in progress
  '/api/health', // health checks
  '/_next/', // static assets needed by the maintenance page
  '/favicon.ico',
  '/icon.png',
  '/apple-icon.png',
  '/logo-mark.png',
  '/logo.png',
  '/maintenance',
]);

export function isAllowedPath(pathname) {
  const path = String(pathname || '');
  return ALLOW_PREFIXES.some((prefix) => {
    if (prefix.endsWith('/')) return path.startsWith(prefix);
    return path === prefix || path.startsWith(`${prefix}/`);
  });
}

export function isApiPath(pathname) {
  return String(pathname || '').startsWith('/api/');
}

// ---------- text safety ----------

export function cleanText(value, max) {
  const text = String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n?/g, '\n');
  return text.slice(0, max);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeWithBreaks(value) {
  return escapeHtml(value).replace(/\n/g, '<br>\n');
}

// ---------- stored setting ----------

function isoOrNull(value) {
  if (value == null || value === '') return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export function normalizeSetting(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const mode = ['off', 'on', 'scheduled'].includes(source.mode) ? source.mode : 'off';
  const title = cleanText(source.title, 80).trim() || DEFAULT_SETTING.title;
  const message = cleanText(source.message, 600).trim() || DEFAULT_SETTING.message;
  const warn = Number(source.warnMinutes);
  return {
    version: STORE_VERSION,
    mode,
    startsAt: isoOrNull(source.startsAt),
    endsAt: isoOrNull(source.endsAt),
    title: title.slice(0, 80),
    message: message.slice(0, 600),
    contact: cleanText(source.contact, 160).trim().slice(0, 160),
    showEndsAt: source.showEndsAt !== false,
    accent: ACCENTS[source.accent] ? source.accent : DEFAULT_SETTING.accent,
    animation: ANIMATIONS.some((a) => a.id === source.animation) ? source.animation : DEFAULT_SETTING.animation,
    warnMinutes: Number.isFinite(warn) ? Math.min(120, Math.max(0, Math.round(warn))) : 15,
    updatedAt: Number.isFinite(Number(source.updatedAt)) ? Number(source.updatedAt) : 0,
  };
}

// forceOff reads a caller-supplied env by default, so edge code can pass its
// own environment without importing node modules.
export function forceOff(env = (typeof process !== 'undefined' ? process.env : undefined)) {
  return env?.MAINTENANCE_FORCE_OFF === '1';
}

// Only an explicit "on" (or an in-window schedule) turns maintenance on.
export function isActiveAt(setting, now = Date.now(), env = undefined) {
  if (forceOff(env)) return false;
  const s = normalizeSetting(setting);
  if (s.mode === 'on') {
    if (s.endsAt && now >= Date.parse(s.endsAt)) return false;
    return true;
  }
  if (s.mode === 'scheduled') {
    if (!s.startsAt || !s.endsAt) return false;
    return now >= Date.parse(s.startsAt) && now < Date.parse(s.endsAt);
  }
  return false;
}

export function stateAt(setting, now = Date.now(), env = undefined) {
  if (forceOff(env)) return 'inactive';
  const s = normalizeSetting(setting);
  if (s.mode === 'off') return 'inactive';
  if (s.mode === 'on') return s.endsAt && now >= Date.parse(s.endsAt) ? 'ended' : 'active';
  if (!s.startsAt || !s.endsAt) return 'inactive';
  if (now < Date.parse(s.startsAt)) return 'scheduled';
  if (now < Date.parse(s.endsAt)) return 'active';
  return 'ended';
}

export function retryAfterSeconds(setting, now = Date.now()) {
  const s = normalizeSetting(setting);
  if (!s.endsAt) return null;
  const seconds = Math.ceil((Date.parse(s.endsAt) - now) / 1000);
  return seconds > 0 ? seconds : 0;
}

export function upcomingStart(setting, now = Date.now(), env = undefined) {
  if (forceOff(env)) return null;
  const s = normalizeSetting(setting);
  if (s.mode !== 'scheduled' || !s.startsAt) return null;
  const start = Date.parse(s.startsAt);
  const warnMs = s.warnMinutes * 60_000;
  if (now < start && start - now <= warnMs) return { startsAt: s.startsAt, warnMinutes: s.warnMinutes };
  return null;
}

export function validateSave(input, now = Date.now()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, status: 400, error: 'The settings are not valid.' };
  }
  const title = cleanText(input.title, 81).trim();
  if (!title) return { ok: false, status: 400, error: 'Add a title.' };
  if (title.length > 80) return { ok: false, status: 400, error: 'The title must be 80 characters or fewer.' };
  const message = cleanText(input.message, 601).trim();
  if (!message) return { ok: false, status: 400, error: 'Add a message.' };
  if (message.length > 600) return { ok: false, status: 400, error: 'The message must be 600 characters or fewer.' };
  const mode = input.mode;
  if (!['off', 'on', 'scheduled'].includes(mode)) {
    return { ok: false, status: 400, error: 'Choose Off, On now, or Scheduled.' };
  }
  const startsAt = input.startsAt == null || input.startsAt === '' ? null : isoOrNull(input.startsAt);
  const endsAt = input.endsAt == null || input.endsAt === '' ? null : isoOrNull(input.endsAt);
  if ((input.startsAt && !startsAt) || (input.endsAt && !endsAt)) {
    return { ok: false, status: 400, error: 'The start and end times are not valid.' };
  }
  if (mode === 'scheduled' && (!startsAt || !endsAt)) {
    return { ok: false, status: 400, error: 'Add a start and an end time.' };
  }
  if (startsAt && endsAt) {
    if (Date.parse(endsAt) <= Date.parse(startsAt)) {
      return { ok: false, status: 400, error: 'The end time must be after the start time.' };
    }
    if (Date.parse(endsAt) - Date.parse(startsAt) > MAX_WINDOW_MS) {
      return { ok: false, status: 400, error: 'The scheduled time must be under 7 days.' };
    }
  }
  const setting = normalizeSetting({
    ...input,
    title,
    message,
    mode,
    startsAt: mode === 'off' ? null : startsAt,
    endsAt: mode === 'off' ? null : endsAt,
    updatedAt: now,
  });
  return { ok: true, setting };
}

// ---------- public views ----------

// Exactly six fields for GET /api/maintenance/status. Nothing else.
export function publicPayload(raw, now = Date.now(), env = undefined) {
  const s = normalizeSetting(raw);
  const active = isActiveAt(s, now, env);
  const state = stateAt(s, now, env);
  const showEnd = Boolean(s.showEndsAt && s.endsAt && (active || state === 'scheduled'));
  return {
    active,
    title: s.title,
    message: s.message,
    endsAt: showEnd ? s.endsAt : null,
    accent: s.accent,
    animation: s.animation,
  };
}

// Parse a raw stored JSON string. Any problem means the default (open) setting,
// so a missing or broken store never blocks the site.
export function parseStoredSetting(text) {
  if (!text) return normalizeSetting(null);
  try { return normalizeSetting(JSON.parse(String(text))); }
  catch { return normalizeSetting(null); }
}

// ---------- guard decision (shared by middleware) ----------

export function decide({ pathname, setting, isOwner = false, now = Date.now(), env = undefined }) {
  if (forceOff(env)) return null;
  if (isAllowedPath(pathname)) return null;
  if (!isActiveAt(setting, now, env)) return null;
  if (isOwner) return null;
  const s = normalizeSetting(setting);
  return {
    status: 503,
    isApi: isApiPath(pathname),
    retryAfter: retryAfterSeconds(s, now),
    endsAt: s.endsAt || null,
    title: s.title,
    message: s.message,
    contact: s.contact || '',
    accent: s.accent,
    animation: s.animation,
    showEndsAt: s.showEndsAt,
  };
}

// ---------- edge-safe owner check (middleware) ----------
// The owner cookie is HMAC-SHA256(ADMIN_PASSWORD, 'synthai-admin') hex.
// Middleware runs on the edge runtime, where node:crypto is unavailable,
// so verify with WebCrypto. Returns false when no password is configured.

export function readCookieValue(header, name) {
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return '';
}

function timingSafeEqualText(a, b) {
  const sa = String(a || ''), sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i += 1) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

export async function isOwnerRequest(request, env = (typeof process !== 'undefined' ? process.env : undefined)) {
  const password = String(env?.ADMIN_PASSWORD || '');
  if (!password) return false;
  const presented = readCookieValue(request?.headers?.get?.('cookie') || '', 'synthai_admin');
  if (!presented) return false;
  try {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('synthai-admin'));
    const expected = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return timingSafeEqualText(presented, expected);
  } catch {
    return false;
  }
}

// ---------- visitor page renderer (shared by middleware and preview) ----------

function accentValue(accent) {
  return ACCENTS[accent]?.value || ACCENTS.indigo.value;
}

const MAINT_SCRIPT = `(function(){var endsAt=document.body.getAttribute('data-ends-at')||'',st=document.getElementById('maint-status'),ce=document.getElementById('maint-countdown'),delay=30000,timer=null;function pad(n){return String(n).padStart(2,'0')}function tick(){if(!endsAt)return;var diff=Math.max(0,Date.parse(endsAt)-Date.now()),s=Math.floor(diff/1000),d=Math.floor(s/86400);s-=d*86400;var h=Math.floor(s/3600);s-=h*3600;var m=Math.floor(s/60),sec=s-m*60;if(ce)ce.textContent=(d?d+'d ':'')+pad(h)+':'+pad(m)+':'+pad(sec)}function checkNow(){fetch('/api/maintenance/status',{cache:'no-store'}).then(function(r){return r.json()}).then(function(data){if(!data.active){window.location.reload();return}if(st)st.textContent='Still down for maintenance. Checking again soon.';delay=Math.min(120000,delay*2);timer=setTimeout(checkNow,delay)}).catch(function(){if(st)st.textContent='Could not check just now. Try the button below.';delay=Math.min(120000,delay*2);timer=setTimeout(checkNow,delay)})}var btn=document.getElementById('maint-check');if(btn)btn.addEventListener('click',function(){clearTimeout(timer);checkNow()});if(ce){tick();setInterval(tick,1000)}timer=setTimeout(checkNow,30000)})();`;

export function renderMaintenanceHtml(input = {}, { preview = false } = {}) {
  const s = normalizeSetting(input);
  const accent = accentValue(s.accent);
  const animation = ANIMATIONS.some((a) => a.id === s.animation) ? s.animation : 'orbit';
  const endsAt = s.showEndsAt && s.endsAt ? s.endsAt : '';
  const countdown = endsAt
    ? '<div class="maint-timer"><div class="maint-count" id="maint-countdown" role="status" aria-live="polite" aria-label="Time remaining">--:--:--</div><div class="maint-count-label">until we\u0027re back</div></div>'
    : '<p class="maint-msg">We\u0027ll be back shortly.</p>';
  const contact = s.contact ? `<p class="maint-contact">${escapeWithBreaks(s.contact)}</p>` : '';
  const note = preview ? '<p class="maint-preview-note">Owner preview \u2014 visitors see this page when maintenance is on.</p>' : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>${escapeHtml(s.title)} \u00b7 SYNTH</title><style>:root{--accent:${accent};color-scheme:dark}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#05070f;color:#eef1ff;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.maint-wrap{min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:calc(24px + env(safe-area-inset-top)) calc(20px + env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) calc(20px + env(safe-area-inset-left));background:radial-gradient(60% 50% at 50% 0%,${accent}26,transparent 70%),radial-gradient(50% 40% at 80% 100%,#8b5cf626,transparent 70%),#05070f}.maint-card{width:min(560px,100%);text-align:center;animation:maint-in .7s cubic-bezier(.22,1,.36,1) both}@keyframes maint-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}.maint-logo{display:block;margin:0 auto 18px;width:56px;height:56px}.maint-eyebrow{font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin:0 0 10px;font-weight:600}.maint-title{font-size:clamp(28px,7vw,42px);line-height:1.12;margin:0 0 14px;font-weight:700;letter-spacing:-.01em}.maint-msg{font-size:16px;line-height:1.6;color:#c6cdea;max-width:46ch;margin:0 auto 8px;white-space:pre-line}.maint-contact{font-size:14px;line-height:1.6;color:#9db8ff;margin:10px auto 0;max-width:46ch}.maint-timer{margin:22px auto 6px}.maint-count{font-size:clamp(30px,9vw,44px);font-variant-numeric:tabular-nums;font-weight:650;letter-spacing:.02em;color:#fff}.maint-count-label{font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#8b97b6;margin-top:4px}.maint-status{font-size:13px;color:#8b97b6;min-height:1.4em;margin:8px 0 18px}.maint-btn{appearance:none;border:1px solid var(--accent);background:transparent;color:#fff;font:inherit;font-size:14px;font-weight:600;padding:11px 22px;border-radius:999px;cursor:pointer;min-height:44px}.maint-btn:hover{background:var(--accent);color:#05070f}.maint-btn:focus-visible{outline:3px solid #fff;outline-offset:3px}.maint-anim{margin:26px auto 0;width:120px;height:120px;position:relative}.anim-orbit .ring{position:absolute;inset:0;border-radius:50%;border:2px solid var(--accent);animation:maint-spin 9s linear infinite}.anim-orbit .ring::after{content:"";position:absolute;top:-7px;left:50%;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:var(--accent)}.anim-orbit .core{position:absolute;inset:38px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff,var(--accent))}@keyframes maint-spin{to{transform:rotate(360deg)}}.anim-pulse .core{position:absolute;inset:34px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff,var(--accent));animation:maint-pulse 2.4s ease-in-out infinite}.anim-pulse .halo{position:absolute;inset:0;border-radius:50%;border:2px solid var(--accent);animation:maint-pulse 2.4s ease-in-out infinite}@keyframes maint-pulse{0%,100%{transform:scale(1);opacity:.9}50%{transform:scale(1.14);opacity:.45}}.anim-drift .core{position:absolute;inset:30px 18px;border-radius:42% 58% 55% 45%/48% 42% 58% 52%;background:linear-gradient(135deg,#fff,var(--accent));animation:maint-drift 7s ease-in-out infinite alternate}@keyframes maint-drift{from{transform:translate(-8px,-6px) rotate(-4deg)}to{transform:translate(8px,6px) rotate(4deg)}}.anim-minimal .core{position:absolute;inset:52px;border-radius:50%;background:var(--accent)}.maint-preview-note{font-size:12px;color:#fbbf24;margin-top:16px}@media(prefers-reduced-motion:reduce){.maint-card{animation:none!important}.anim-orbit .ring,.anim-pulse .core,.anim-pulse .halo,.anim-drift .core{animation:none!important}*{scroll-behavior:auto!important}}@media(max-width:360px){.maint-title{font-size:26px}.maint-msg{font-size:15px}}</style></head><body data-ends-at="${escapeHtml(endsAt)}"><main class="maint-wrap"><div class="maint-card"><img class="maint-logo" src="/logo-mark.png" alt="" width="56" height="56"><p class="maint-eyebrow">SYNTH</p><h1 class="maint-title">${escapeWithBreaks(s.title)}</h1><p class="maint-msg">${escapeWithBreaks(s.message)}</p>${contact}${countdown}<p class="maint-status" id="maint-status" role="status" aria-live="polite">We\u0027ll check for you and reopen this page when we\u0027re back.</p><button type="button" class="maint-btn" id="maint-check">Check again</button>${note}<details class="maint-owner"><summary>Owner sign in</summary><form id="maint-owner-form"><input type="password" id="maint-owner-pw" placeholder="Admin password" autocomplete="current-password" /><button type="submit" class="maint-btn">Sign in</button></form><p id="maint-owner-status" class="maint-status" role="status" aria-live="polite"></p></details><div class="maint-anim anim-${animation}" aria-hidden="true"><div class="ring"></div><div class="halo"></div><div class="core"></div></div></div></main><script>${MAINT_SCRIPT}</script><script>(function(){var f=document.getElementById('maint-owner-form');if(!f)return;f.addEventListener('submit',function(e){e.preventDefault();var s=document.getElementById('maint-owner-status');var b=f.querySelector('button');if(b)b.disabled=true;fetch('/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:document.getElementById('maint-owner-pw').value})}).then(function(r){if(r.ok){window.location.reload();return;}return r.json().then(function(d){if(s)s.textContent=d.error||'Sign in failed.';});}).catch(function(){if(s)s.textContent='Could not reach the server.';}).finally(function(){if(b)b.disabled=false;});});})();</script></body></html>`;
}
