'use client';
import { useEffect, useState } from 'react';

const DISMISS_KEY = 'synth-maintenance-banner-dismissed';

export default function MaintenanceBanner() {
  const [upcoming, setUpcoming] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [setting, setSetting] = useState(null);

  useEffect(() => {
    try { setDismissed(localStorage.getItem(DISMISS_KEY) === '1'); } catch {}
  }, []);

  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const r = await fetch('/api/maintenance/warning', { cache: 'no-store' });
        if (!r.ok) return;
        const j = await r.json().catch(() => ({}));
        if (!alive) return;
        setSetting(j.warning || {});
        setUpcoming(j.warning || null);
      } catch {}
    }
    poll();
    const t = setInterval(poll, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  if (!upcoming || dismissed || !setting) return null;

  const start = new Date(upcoming.startsAt);
  const hh = String(start.getHours()).padStart(2, '0');
  const mm = String(start.getMinutes()).padStart(2, '0');

  function dismiss() {
    setDismissed(true);
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch {}
  }

  return (
    <div className="maintenance-banner" role="status" aria-live="polite">
      <span>
        Maintenance begins at {hh}:{mm}. Download or save your work now.
        {' '}Your SYNTHCODE working copy lives only in this open page and is lost on refresh.
      </span>
      <button type="button" className="maintenance-banner-close" onClick={dismiss} aria-label="Dismiss maintenance warning">×</button>
    </div>
  );
}
