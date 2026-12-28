'use client';
import { useState } from 'react';
import { browserSupabase } from '../../lib/supabase/browser';
import { authErrorMessage } from '../../lib/supabase/auth-messages';

const PROVIDERS = [
  { id: 'google', label: 'Continue with Google' },
  { id: 'github', label: 'Continue with GitHub' },
];

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.6 39.6 16.3 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.2-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.2.8-.6v-2.2c-3.2.7-3.9-1.4-3.9-1.4-.5-1.3-1.3-1.7-1.3-1.7-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2a11 11 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z" />
    </svg>
  );
}

export default function OAuthButtons({ supabaseUrl, supabaseKey, next, onError }) {
  const [busy, setBusy] = useState('');

  async function start(provider) {
    if (onError) onError('');
    const supabase = browserSupabase(supabaseUrl, supabaseKey);
    if (!supabase) {
      if (onError) onError('Accounts are not configured yet.');
      return;
    }
    setBusy(provider);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?method=oauth&next=${encodeURIComponent(next)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
        },
      });
      if (error) {
        if (onError) onError(authErrorMessage(error, 'Could not start social sign-in. Try again.'));
        setBusy('');
      }
    } catch {
      if (onError) onError('Could not reach the account service. Check your connection and try again.');
      setBusy('');
    }
  }

  return (
    <div className="auth-oauth">
      {PROVIDERS.map((provider) => (
        <button
          key={provider.id}
          type="button"
          className="auth-oauth-btn"
          onClick={() => start(provider.id)}
          disabled={Boolean(busy)}
        >
          {provider.id === 'google' ? <GoogleIcon /> : <GitHubIcon />}
          <span>{busy === provider.id ? 'Redirecting…' : provider.label}</span>
        </button>
      ))}
    </div>
  );
}
