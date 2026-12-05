'use client';

import { useState } from 'react';

export default function UnsubscribeForm({ token }) {
  const [state, setState] = useState({ status: 'idle', message: '' });

  async function confirm() {
    if (!token || state.status === 'busy') return;
    setState({ status: 'busy', message: '' });
    try {
      const response = await fetch('/api/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Unsubscribe failed.');
      setState({ status: 'done', message: 'You are unsubscribed. You will not receive further SYNTH emails at this address.' });
    } catch (error) {
      setState({ status: 'error', message: String(error?.message || 'Unsubscribe failed.').slice(0, 200) });
    }
  }

  if (!token) return <p className="sub-status is-error" role="status">This unsubscribe link is missing its token. Open the link from the email again.</p>;

  if (state.status === 'done') return <p className="sub-status is-done" role="status" aria-live="polite">{state.message}</p>;

  return (
    <div className="unsub-actions">
      <button className="du-btn" type="button" onClick={confirm} disabled={state.status === 'busy'}>
        {state.status === 'busy' ? 'Unsubscribing…' : 'Unsubscribe me'}
      </button>
      <p className="sub-note">You will stop receiving SYNTH status and Dev update emails at this address. You can subscribe again at any time.</p>
      {state.message && <p className="sub-status is-error" role="status" aria-live="polite">{state.message}</p>}
    </div>
  );
}
