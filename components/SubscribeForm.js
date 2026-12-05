'use client';

import { useState } from 'react';

const TOPIC_COPY = {
  status: 'Outages and resolutions',
  updates: 'Dev updates and new features',
};

export default function SubscribeForm({ variant = 'updates' }) {
  const [email, setEmail] = useState('');
  const [topics, setTopics] = useState({ status: true, updates: true });
  const [state, setState] = useState({ status: 'idle', message: '' });

  const isStatus = variant === 'status';
  const chosen = Object.keys(TOPIC_COPY).filter((topic) => topics[topic]);

  function toggle(topic) {
    setTopics((current) => ({ ...current, [topic]: !current[topic] }));
  }

  async function submit(event) {
    event.preventDefault();
    if (state.status === 'busy') return;
    setState({ status: 'busy', message: '' });
    try {
      const response = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, topics: chosen, source: isStatus ? 'status' : 'dev-updates' }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Subscription could not be saved.');
      setEmail('');
      setState({
        status: 'done',
        message: result.deliverable === false
          ? 'You are on the list. Email delivery is not switched on for this deployment yet.'
          : result.created ? 'You are subscribed. Check your inbox for the next update.' : 'You are already on the list — your preferences were updated.',
      });
    } catch (error) {
      setState({ status: 'error', message: String(error?.message || 'Subscription could not be saved.').slice(0, 180) });
    }
  }

  return (
    <section className={`sub-card ${isStatus ? 'sub-card-status' : 'sub-card-updates'}`} aria-labelledby={`sub-title-${variant}`}>
      <div className="sub-copy">
        <p className="sub-eyebrow">{isStatus ? 'Stay informed' : 'Never miss an update'}</p>
        <h2 id={`sub-title-${variant}`}>{isStatus ? 'Get outage updates by email' : 'Get every Dev update by email'}</h2>
        <p>
          {isStatus
            ? 'We email you when SYNTH reports an issue and again when it is resolved. No marketing, and one click to leave.'
            : 'Every DEV UPDATES post lands in your inbox as soon as it is sent — features, fixes and how they work. One click to leave.'}
        </p>
      </div>
      <form className="sub-form" onSubmit={submit}>
        <div className="sub-row">
          <label className="sub-field">
            <span>Email address</span>
            <input
              type="email"
              name="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
              disabled={state.status === 'busy'}
            />
          </label>
          <button className="sub-submit" type="submit" disabled={state.status === 'busy' || !email.trim()}>
            {state.status === 'busy' ? 'Subscribing…' : 'Notify me'}
          </button>
        </div>
        <fieldset className="sub-topics">
          <legend>Send me</legend>
          {Object.entries(TOPIC_COPY).map(([topic, label]) => (
            <label key={topic}>
              <input type="checkbox" checked={topics[topic]} onChange={() => toggle(topic)} />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <p className="sub-note">
          {chosen.length ? `We will email you about: ${chosen.map((topic) => TOPIC_COPY[topic].toLowerCase()).join(' and ')}.` : 'Choose at least one topic to subscribe.'}
        </p>
        {state.message && (
          <p className={`sub-status ${state.status === 'error' ? 'is-error' : 'is-done'}`} role="status" aria-live="polite">{state.message}</p>
        )}
        <p className="sub-foot">Questions or something broken? <a href="/contact">Contact us</a>.</p>
      </form>
    </section>
  );
}
