'use client';

import { useState } from 'react';

const EMPTY = { name: '', email: '', subject: '', message: '', website: '' };

export default function ContactForm() {
  const [draft, setDraft] = useState(EMPTY);
  const [state, setState] = useState({ status: 'idle', message: '' });
  const set = (field) => (event) => setDraft((current) => ({ ...current, [field]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (state.status === 'busy') return;
    setState({ status: 'busy', message: '' });
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'The message could not be sent.');
      setDraft(EMPTY);
      setState({ status: 'done', message: 'Thanks — your message is on its way. We reply to the email address you gave us.' });
    } catch (error) {
      setState({ status: 'error', message: String(error?.message || 'The message could not be sent.').slice(0, 200) });
    }
  }

  return (
    <form className="contact-form" onSubmit={submit}>
      <div className="contact-grid">
        <label className="sub-field">
          <span>Your name</span>
          <input name="name" value={draft.name} onChange={set('name')} autoComplete="name" maxLength={80} placeholder="Ada Lovelace" />
        </label>
        <label className="sub-field">
          <span>Your email</span>
          <input name="email" type="email" value={draft.email} onChange={set('email')} autoComplete="email" required maxLength={254} placeholder="you@example.com" />
        </label>
      </div>
      <label className="sub-field">
        <span>Subject</span>
        <input name="subject" value={draft.subject} onChange={set('subject')} maxLength={140} placeholder="What is this about?" />
      </label>
      <label className="sub-field">
        <span>Message</span>
        <textarea name="message" value={draft.message} onChange={set('message')} required minLength={10} maxLength={4000} rows={7} placeholder="Tell us what happened, what you were building, or what you would like to see." />
      </label>
      <label className="contact-honeypot" aria-hidden="true">
        <span>Leave this field empty</span>
        <input name="website" value={draft.website} onChange={set('website')} tabIndex={-1} autoComplete="off" />
      </label>
      <div className="contact-actions">
        <button className="du-btn" type="submit" disabled={state.status === 'busy'}>{state.status === 'busy' ? 'Sending…' : 'Send message'}</button>
        <span className="contact-note">Your message goes straight to the SYNTH team. We never share your address.</span>
      </div>
      {state.message && <p className={`sub-status ${state.status === 'error' ? 'is-error' : 'is-done'}`} role="status" aria-live="polite">{state.message}</p>}
    </form>
  );
}
