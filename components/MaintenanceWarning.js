'use client';
import { useEffect, useState } from 'react';

function formatRemaining(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  return `${minutes}m ${seconds}s`;
}

export default function MaintenanceWarning() {
  const [warning, setWarning] = useState(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let active = true;
    const check = () => {
      fetch('/api/maintenance/warning', { cache: 'no-store' })
        .then((r) => r.json())
        .then((j) => { if (active) setWarning(j?.warning || null); })
        .catch(() => {});
    };
    check();
    const refresh = window.setInterval(check, 60000);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { active = false; window.clearInterval(refresh); window.clearInterval(tick); };
  }, []);

  if (!warning?.startsAt) return null;
  const start = Date.parse(warning.startsAt);
  if (!Number.isFinite(start) || start <= now) return null;
  return (
    <div role="status" style={{ background: '#1f2937', color: '#fbbf24', padding: '8px 12px', textAlign: 'center', fontSize: '14px' }}>
      Scheduled maintenance starts in {formatRemaining(start - now)} (at {new Date(start).toLocaleString()}).
    </div>
  );
}