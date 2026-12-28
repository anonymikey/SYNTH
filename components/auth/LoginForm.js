'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { browserSupabase } from '../../lib/supabase/browser';
import { authErrorMessage, cleanEmail, validEmail } from '../../lib/supabase/auth-messages';
import OAuthButtons from './OAuthButtons';

const LONG_BREAK_MS = 14 * 24 * 60 * 60 * 1000;

export default function LoginForm({ supabaseUrl, supabaseKey, next, initialEmail = '', notice = '' }) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState(notice);

  useEffect(() => {
    if (initialEmail) return;
    try {
      const saved = localStorage.getItem('synth-last-email') || '';
      if (saved) setEmail(saved);
      const last = Number(localStorage.getItem('synth-last-login') || 0);
      if (saved && last && Date.now() - last > LONG_BREAK_MS) {
        setInfo('Welcome back. Use your password, or email yourself a fresh sign-in code.');
      }
    } catch {
      // Local storage is optional.
    }
  }, [initialEmail]);

  function remember(clean) {
    try {
      localStorage.setItem('synth-last-email', clean);
      localStorage.setItem('synth-last-login', String(Date.now()));
    } catch {
      // Local storage is optional.
    }
  }

  async function signIn(event) {
    event.preventDefault();
    setError('');
    setInfo('');
    const clean = cleanEmail(email);
    if (!validEmail(clean)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password, or email yourself a sign-in code.');
      return;
    }
    const supabase = browserSupabase(supabaseUrl, supabaseKey);
    if (!supabase) {
      setError('Accounts are not configured yet.');
      return;
    }
    setBusy('password');
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: clean, password });
      if (signInError) {
        setError(authErrorMessage(signInError));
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

  async function sendCode() {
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
    setBusy('code');
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: clean,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      if (otpError) {
        setError(authErrorMessage(otpError, 'We could not send a code to that email. Check the address, or create an account first.'));
        return;
      }
      try {
        localStorage.setItem('synth-last-email', clean);
      } catch {
        // Local storage is optional.
      }
      router.push(`/confirm?email=${encodeURIComponent(clean)}&next=${encodeURIComponent(next)}&type=login&sent=1`);
    } catch {
      setError('Could not reach the account service. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  }

  return (
    <form className="auth-form" onSubmit={signIn} noValidate>
      <div className="auth-form-head">
        <h2>Welcome back</h2>
        <p>Sign in to open your SYNTH workspace.</p>
      </div>
      {error && <p className="auth-error" role="alert">{error}</p>}
      {info && <p className="auth-notice" role="status">{info}</p>}
      <OAuthButtons supabaseUrl={supabaseUrl} supabaseKey={supabaseKey} next={next} onError={setError} />
      <div className="auth-divider"><span>or use email</span></div>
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
        <span>Password</span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <div className="auth-forgot">
        <Link href={`/reset?email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`}>Forgot password?</Link>
      </div>
      <button type="submit" className="primary auth-submit" disabled={Boolean(busy)}>
        {busy === 'password' ? 'Signing in…' : 'Sign in'}
      </button>
      <div className="auth-divider"><span>or</span></div>
      <button type="button" className="auth-secondary" onClick={sendCode} disabled={Boolean(busy)}>
        {busy === 'code' ? 'Sending code…' : 'Email me a sign-in code'}
      </button>
      <p className="auth-switch">
        New to SYNTH? <Link href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link>
      </p>
    </form>
  );
}
