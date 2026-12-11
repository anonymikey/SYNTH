'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ACCENTS, ANIMATIONS, TEMPLATES } from '../lib/maintenance-config.js';
import { safeFrontendText } from '../lib/brand-view.js';

const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
const pad = (n) => String(n).padStart(2, '0');

function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(value) {
  if (!value) return null;
  const d = new Date(value); // local time -> UTC ISO
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}
function humanDuration(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '';
  const s = Math.max(0, Math.round(seconds));
  const d = Math.floor(s / 86400); const h = Math.floor((s - d * 86400) / 3600); const m = Math.floor((s - d * 86400 - h * 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m`;
  return `${s}s`;
}
function stateLabel(state) {
  return { inactive: 'Inactive', scheduled: 'Scheduled', active: 'Active', ended: 'Ended' }[state] || 'Inactive';
}
const CHECKBOX_STYLE = { display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 };

export default function MaintenanceAdmin({ active }) {
  const [setting, setSetting] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [tz, setTz] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const timerRef = useRef(null);

  useEffect(() => { try { setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || ''); } catch {} }, []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/maintenance', { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'The maintenance setting could not be loaded.');
      setSetting(j.setting);
      setDraft({
        mode: j.setting.mode || 'off',
        title: j.setting.title || '',
        message: j.setting.message || '',
        contact: j.setting.contact || '',
        showEndsAt: j.setting.showEndsAt !== false,
        accent: j.setting.accent || 'indigo',
        animation: j.setting.animation || 'orbit',
        startsAt: j.setting.startsAt || '',
        endsAt: j.setting.endsAt || '',
        warnMinutes: Number.isFinite(Number(j.setting.warnMinutes)) ? Number(j.setting.warnMinutes) : 15,
      });
      setLoaded(true);
    } catch (e) {
      setStatus(safeFrontendText(e.message || e));
      setLoaded(true);
    }
  }, []);

  useEffect(() => { if (active && !loaded) load(); }, [active, loaded, load]);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const previewSetting = useMemo(() => ({
    title: draft?.title || setting?.title || '',
    message: draft?.message || setting?.message || '',
    contact: draft?.contact || '',
    accent: draft?.accent || 'indigo',
    animation: draft?.animation || 'orbit',
    showEndsAt: draft?.showEndsAt !== false,
    endsAt: draft?.endsAt || setting?.endsAt || null,
  }), [draft, setting]);

  const rangeError = useMemo(() => {
    if (!draft || draft.mode === 'off') return '';
    const start = draft.startsAt ? Date.parse(fromLocalInput(draft.startsAt)) : NaN;
    const end = draft.endsAt ? Date.parse(fromLocalInput(draft.endsAt)) : NaN;
    if (draft.mode === 'scheduled' && (!draft.startsAt || !draft.endsAt)) return 'Add a start and an end time.';
    if (draft.startsAt && draft.endsAt && end <= start) return 'The end time must be after the start time.';
    if (draft.startsAt && draft.endsAt && end - start > 7 * 24 * 60 * 60 * 1000) return 'The scheduled time must be under 7 days.';
    return '';
  }, [draft]);

  async function save(event) {
    event.preventDefault();
    if (!draft || busy || rangeError) return;
    setBusy(true); setStatus('');
    try {
      const body = {
        mode: draft.mode,
        title: draft.title,
        message: draft.message,
        contact: draft.contact,
        showEndsAt: draft.showEndsAt,
        accent: draft.accent,
        animation: draft.animation,
        warnMinutes: draft.warnMinutes,
        startsAt: draft.mode === 'off' ? null : fromLocalInput(draft.startsAt),
        endsAt: draft.mode === 'off' ? null : fromLocalInput(draft.endsAt),
        baseVersion: Number(setting?.updatedAt || 0),
      };
      const r = await post('/api/admin/maintenance', body);
      const j = await r.json().catch(() => ({}));
      if (r.status === 409) { setStatus('These settings changed since you loaded them. Reloading…'); await load(); return; }
      if (!r.ok) throw new Error(j.error || 'The settings could not be saved.');
      setSetting(j.setting);
      setDraft((d) => ({ ...d, startsAt: j.setting.startsAt || '', endsAt: j.setting.endsAt || '', mode: j.setting.mode }));
      setStatus('Saved. The site follows the setting right away.');
    } catch (e) {
      setStatus(safeFrontendText(e.message || e));
    } finally { setBusy(false); }
  }

  function periodText() {
    if (!setting) return '';
    const bits = [];
    if (setting.startsInSeconds != null) bits.push(`Starts in ${humanDuration(Math.max(0, setting.startsInSeconds - (Date.now() - now) / 1000))}`);
    if (setting.endsInSeconds != null) bits.push(`Ends in ${humanDuration(setting.endsInSeconds)}`);
    return bits.join(' · ');
  }

  if (!loaded) return <section><p className="empty">Loading maintenance settings…</p></section>;
  if (!setting && !draft) return <section><p className="err">{status || 'The maintenance setting could not be loaded.'}</p></section>;
  const d = draft;

  return (
    <section className="maintenance-admin">
      <h2>Maintenance mode</h2>
      <p className="muted">While maintenance is on, every visitor sees the maintenance page and API requests are refused. You, as the owner, can still use the whole platform. Set <code>MAINTENANCE_FORCE_OFF=1</code> in the server settings to switch it off at once if you are ever locked out.</p>
      {setting.forceOff && <p className="err">MAINTENANCE_FORCE_OFF is set. Maintenance is off no matter what is saved here.</p>}
      <div className="stats">
        <div><b>{stateLabel(setting.state)}</b>current state</div>
        <div><b>{setting.mode === 'off' ? 'Off' : setting.mode}</b>saved mode</div>
        <div><b>{periodText() || '—'}</b>window</div>
      </div>
      {setting.warnMinutes != null && d.mode === 'scheduled' && (
        <p className="muted">Visitors see a warning banner {d.warnMinutes} minutes before a scheduled start. The message says: “Maintenance begins at HH:MM. Download or save your work now.” It also notes that the SYNTHCODE working copy lives only in the open page and is lost on refresh.</p>
      )}

      <form onSubmit={save} className="maintenance-form">
        <div className="maintenance-row">
          <span id="maint-mode-label" style={{ fontSize: 13 }}>Maintenance</span>
          <div role="radiogroup" aria-labelledby="maint-mode-label" className="maintenance-modes">
            {[['off', 'Off'], ['on', 'On now'], ['scheduled', 'Scheduled']].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={d.mode === value} className={d.mode === value ? 'on' : ''} onClick={() => setDraft({ ...d, mode: value })}>{label}</button>
            ))}
          </div>
        </div>

        <div className="maintenance-row">
          <label htmlFor="maint-template">Start from a template</label>
          <select id="maint-template" defaultValue="" onChange={(e) => {
            const t = TEMPLATES.find((x) => x.id === e.target.value);
            if (t) setDraft({ ...d, title: t.title, message: t.message });
            e.target.value = '';
          }}>
            <option value="">Choose…</option>
            {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>

        <label htmlFor="maint-title">Title <span className="muted">({d.title.length}/80)</span></label>
        <input id="maint-title" value={d.title} maxLength={80} onChange={(e) => setDraft({ ...d, title: e.target.value })} />

        <label htmlFor="maint-message">Message <span className="muted">({d.message.length}/600)</span></label>
        <textarea id="maint-message" rows={6} value={d.message} maxLength={600} onChange={(e) => setDraft({ ...d, message: e.target.value })} />
        <p className="muted">Plain text with line breaks only. No HTML.</p>

        <label htmlFor="maint-contact">Contact line or status link (optional)</label>
        <input id="maint-contact" value={d.contact} maxLength={160} onChange={(e) => setDraft({ ...d, contact: e.target.value })} placeholder="Questions? Email support@example.com" />

        <div className="maintenance-row">
          <label style={CHECKBOX_STYLE}><input type="checkbox" checked={d.showEndsAt} onChange={(e) => setDraft({ ...d, showEndsAt: e.target.checked })} /> Show “Expected back at”</label>
          <label htmlFor="maint-accent">Accent colour</label>
          <select id="maint-accent" value={d.accent} onChange={(e) => setDraft({ ...d, accent: e.target.value })}>
            {Object.values(ACCENTS).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
          <label htmlFor="maint-animation">Animation</label>
          <select id="maint-animation" value={d.animation} onChange={(e) => setDraft({ ...d, animation: e.target.value })}>
            {ANIMATIONS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </div>

        {d.mode === 'scheduled' && (
          <>
            <p className="muted">Times are entered in {tz || 'your browser timezone'} and stored in UTC.</p>
            <div className="maintenance-row">
              <label htmlFor="maint-start">Start date and time</label>
              <input id="maint-start" type="datetime-local" value={toLocalInput(d.startsAt)} onChange={(e) => setDraft({ ...d, startsAt: e.target.value })} />
              <label htmlFor="maint-end">End date and time</label>
              <input id="maint-end" type="datetime-local" value={toLocalInput(d.endsAt)} onChange={(e) => setDraft({ ...d, endsAt: e.target.value })} />
            </div>
            <div className="maintenance-row">
              <label htmlFor="maint-warn">Warn users before a scheduled start (minutes)</label>
              <input id="maint-warn" type="number" min="0" max="120" value={d.warnMinutes} onChange={(e) => setDraft({ ...d, warnMinutes: Number(e.target.value || 0) })} />
            </div>
          </>
        )}
        {d.mode === 'on' && (
          <div className="maintenance-row">
            <label htmlFor="maint-end-on">Expected back at (optional)</label>
            <input id="maint-end-on" type="datetime-local" value={toLocalInput(d.endsAt)} onChange={(e) => setDraft({ ...d, endsAt: e.target.value })} />
            <span className="muted">in {tz || 'your timezone'} — stored in UTC. Leave empty to stay on until you switch it off.</span>
          </div>
        )}
        {rangeError && <p className="err">{rangeError}</p>}

        <div className="row">
          <button className="primary" type="submit" disabled={busy || !!rangeError}>{busy ? 'Saving…' : 'Save maintenance settings'}</button>
          <a href="/maintenance?preview=1" target="_blank" rel="noreferrer">Preview as visitor</a>
          <button type="button" onClick={load} disabled={busy}>Reload</button>
        </div>
        <p className={/changed|failed|could not|must/i.test(status) ? 'err' : 'note'} role="status" aria-live="polite">{status}</p>
      </form>

      <h3>Live preview</h3>
      <p className="muted">This is how the page looks with the text above. It does not save anything.</p>
      <iframe title="Maintenance page preview" sandbox="allow-scripts" srcDoc={previewHtml(previewSetting)} style={{ width: '100%', height: 420, border: '1px solid var(--line)', borderRadius: 16, background: '#05070f' }} />
      <p className="muted">Updated {setting.updatedAt ? new Date(setting.updatedAt).toLocaleString() : 'never'}.</p>
    </section>
  );
}

function previewHtml(s) {
  // Inline preview: a small static copy of the visitor page. The real page
  // (middleware + /maintenance?preview=1) is the source of truth.
  const accent = { indigo: '#818cf8', violet: '#a78bfa', teal: '#2dd4bf', amber: '#fbbf24', rose: '#fb7185' }[s.accent] || '#818cf8';
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const count = s.endsAt ? Math.max(0, Math.ceil((Date.parse(s.endsAt) - Date.now()) / 1000)) : null;
  const countText = count == null ? "We'll be back shortly." : `${Math.floor(count / 3600)}:${pad(Math.floor((count % 3600) / 60))}:${pad(count % 60)}`;
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#05070f;color:#eef1ff;font-family:Inter,system-ui,sans-serif}main{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center}h1{font-size:32px;margin:8px 0}.msg{color:#c6cdea;line-height:1.6;white-space:pre-line}.c{font-size:34px;font-variant-numeric:tabular-nums}.eye{color:' + accent + ';letter-spacing:.22em;text-transform:uppercase;font-size:12px}</style></head><body><main><div><p class="eye">SYNTH</p><h1>' + esc(s.title) + '</h1><p class="msg">' + esc(s.message) + '</p>' + (s.contact ? '<p class="msg">' + esc(s.contact) + '</p>' : '') + '<div class="c">' + esc(countText) + '</div></div></main></body></html>';
}
