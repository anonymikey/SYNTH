'use client';
import { useEffect, useState } from 'react';

const ITEMS = [
  { key: 'supabase', label: 'Supabase' },
  { key: 'storage', label: 'Storage' },
  { key: 'email', label: 'Email' },
];

export default function HealthCheck() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch('/api/health', { cache: 'no-store' });
        const data = await response.json();
        if (active) setStatus(data);
      } catch (err) {
        if (active) setError('Health check could not be loaded.');
      }
    })();
    return () => { active = false; };
  }, []);

  return (
    <main className="health-page">
      <h1>SYNTH health</h1>
      <p>Configuration checks for Supabase, storage, and email.</p>
      {error && <p role="alert">{error}</p>}
      <ul>
        {ITEMS.map((item) => {
          const value = status?.[item.key];
          const configured = typeof value === 'boolean' ? value : Boolean(value?.configured);
          return (
            <li key={item.key}>
              <span>{item.label}</span>
              <span>{status ? (configured ? 'OK' : 'Missing') : 'Checking…'}</span>
            </li>
          );
        })}
      </ul>
      {status && <p>{status.ok ? 'All checks passed.' : 'Some checks need attention.'}</p>}
    </main>
  );
}

// Aliases for common names.
export { default as HealthStatus } from './HealthCheck';
export { default as HealthDashboard } from './HealthCheck';