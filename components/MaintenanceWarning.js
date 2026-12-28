'use client';
import { useEffect, useState } from 'react';

export default function MaintenanceWarning() {
  const [warning, setWarning] = useState(null);

  useEffect(() => {
    let active = true;
    const check = () => {
      fetch('/api/maintenance/warning', { cache: 'no-store' })
        .then((r) => r.json())
        .then((j) => { if (active) setWarning(j?.warning || null); })
        .catch(() => {});
    };
    check();
    const timer = window.setInterval(check, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  if (!warning?.startsAt) return null;
  return (
    <div role="status" style={{ background: '#1f2937', color: '#fbbf24', padding: '8px 12px', textAlign: 'center', fontSize: '14px' }}>
      Scheduled maintenance starts at {new Date(warning.startsAt).toLocaleString()}.
    </div>
  );
}