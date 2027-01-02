'use client';
import { useEffect, useState } from 'react';

const CHOICES = [
  { id: 'updates', title: 'Dev updates', note: 'New features, fixes and release notes from SYNTH.' },
  { id: 'status', title: 'Service status', note: 'Outages, degraded performance and recovery notices.' },
];

// Email choices for the signed-in account. Both switches save as soon as they change.
export default function EmailSettings() {
  const [prefs, setPrefs] = useState({ updates: false, status: false });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch('/api/account/email', { cache: 'no-store' });
        const result = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok || !result.ok) throw new Error(result.error || 'Your email choices could not be loaded.');
        setPrefs({ updates: Boolean(result.updates), status: Boolean(result.status) });
      } catch (failure) {
        if (active) setError(String(failure?.message || 'Your email choices could not be loaded.').slice(0, 180));
      } finally {
        if (active) setLoaded(true);
      }
    })();
    return () => { active = false; };
  }, []);

  async function toggle(id) {
    if (!loaded || saving) return;
    const previous = { ...prefs };
    const next = { updates: prefs.updates, status: prefs.status, [id]: !prefs[id] };
    setPrefs(next);
    setSaving(id);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/account/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Your email choices could not be saved.');
      const saved = { updates: Boolean(result.updates), status: Boolean(result.status) };
      setPrefs(saved);
      const on = [saved.updates ? 'Dev updates' : '', saved.status ? 'status alerts' : ''].filter(Boolean);
      setNotice(on.length ? `Saved. SYNTH will send ${on.join(' and ')} to your account email.` : 'Saved. You will not get update or status emails.');
    } catch (failure) {
      setPrefs(previous);
      setError(String(failure?.message || 'Your email choices could not be saved.').slice(0, 180));
    } finally {
      setSaving('');
    }
  }

  const message = error || notice || (loaded && !prefs.updates && !prefs.status ? 'Both email choices are off.' : '');

  return (
    <section className="pref-section email-settings" aria-labelledby="email-settings-title">
      <div className="pref-heading">
        <div>
          <h3 id="email-settings-title">Email updates</h3>
          <p>Choose which emails SYNTH sends to your account address. Every email includes an unsubscribe link.</p>
        </div>
      </div>
      {CHOICES.map((choice) => (
        <button
          key={choice.id}
          type="button"
          className={'settings-switch email-switch' + (prefs[choice.id] ? ' on' : '')}
          role="switch"
          aria-checked={prefs[choice.id]}
          onClick={() => toggle(choice.id)}
          disabled={!loaded || Boolean(saving)}
        >
          <span className="settings-switch-track" aria-hidden="true"><i /></span>
          <span className="settings-switch-copy">
            <b>{choice.title}</b>
            <small>{saving === choice.id ? 'Saving…' : choice.note}</small>
          </span>
        </button>
      ))}
      <p className={error ? 'settings-wallpaper-error' : 'muted'} role="status" aria-live="polite">{message}</p>
    </section>
  );
}
