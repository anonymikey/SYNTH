'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { browserSupabase } from '../../lib/supabase/browser';
import { authErrorMessage, cleanEmail, validEmail } from '../../lib/supabase/auth-messages';

export default function ConfirmForm({ supabaseUrl, supabaseKey, next, initialEmail = '', type = 'signup', sent = false }) {
  const router = useRouter();
  const isLogin = type === 'login';
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState(
    sent && initialEmail
      ? `We sent a ${isLogin ? 'sign-in' : 'confirmation'} code to ${initialEmail}. Enter it below.`
      : '',
  );

  function remember(clean) {
    try {
      localStorage.setItem('synth-last-email', clean);
      localStorage.setItem('synth-last-login', String(Date.now()));
    } catch {
      // Local storage is optional.
    }
  }

  async function verify(event) {
    event.preventDefault();
    setError('');
    setInfo('');
    const clean = cleanEmail(email);
    if (!validEmail(clean)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!/^\d{6,10}$/.test(code.trim())) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    const supabase = browserSupabase(supabaseUrl, supabaseKey);
    if (!supabase) {
      setError('Accounts are not configured yet.');
      return;
    }
    setBusy('verify');
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: clean,
        token: code.trim(),
        type: isLogin ? 'email' : 'signup',
      });
      if (verifyError) {
        setError(authErrorMessage(verifyError));
        return;
      }
      remember(clean);
      router.replace(next);
      router.refresh();
    } catch {
      setError('Could not reach the account service. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  }

  async function resend() {
    setError('');
    setInfo('');
    const clean = cleanEmail(email);
    if (!validEmail(clean)) {
      setError('Enter a valid email address first.');
      return;
    }
    const supabase = browserSupabase(supabaseUrl, supabaseKey);
    if (!supabase) {
      setError('Accounts are not configured yet.');
      return;
    }
    setBusy('resend');
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
      const result = isLogin
        ? await supabase.auth.signInWithOtp({
          email: clean,
          options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
        })
        : await supabase.auth.resend({
          type: 'signup',
          email: clean,
          options: { emailRedirectTo: redirectTo },
        });
      if (result.error) {
        setError(authErrorMessage(result.error));
        return;
      }
      setInfo(`A new code was sent to ${clean}. Check your inbox and spam folder.`);
    } catch {
      setError('Could not reach the account service. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  }

  return (
    <form className="auth-form" onSubmit={verify} noValidate>
      <div className="auth-form-head">
        <h2>{isLogin ? 'Enter your sign-in code' : 'Confirm your email'}</h2>
        <p>
          {isLogin
            ? 'We sent a one-time code to your inbox. Enter it to open your workspace.'
            : 'Enter the code we sent to finish creating your account.'}
        </p>
      </div>
      {error && <p className="auth-error" role="alert">{error}</p>}
      {info && <p className="auth-notice" role="status">{info}</p>}
      <label className="auth-field">
        <span>Email</span>
        <input
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </label>
      <label className="auth-field">
        <span>6-digit code</span>
        <input
          type="text"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={10}
          placeholder="000000"
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/[^\d]/g, ''))}
          required
        />
      </label>
      <button type="submit" className="primary auth-submit" disabled={Boolean(busy)}>
        {busy === 'verify' ? 'Checking code…' : 'Verify and continue'}
      </button>
      <button type="button" className="auth-secondary" onClick={resend} disabled={Boolean(busy)}>
        {busy === 'resend' ? 'Sending a new code…' : 'Send a new code'}
      </button>
      <p className="auth-switch">
        {isLogin ? (
          <>Back to <Link href={`/login?next=${encodeURIComponent(next)}`}>log in</Link></>
        ) : (
          <>Already confirmed? <Link href={`/login?next=${encodeURIComponent(next)}`}>Log in</Link></>
        )}
      </p>
    </form>
  );
}
