'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { browserSupabase } from '../../lib/supabase/browser';
import { authErrorMessage, cleanEmail, passwordIssue, validEmail } from '../../lib/supabase/auth-messages';
import OAuthButtons from './OAuthButtons';

export default function SignupForm({ supabaseUrl, supabaseKey, next, initialEmail = '' }) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    const clean = cleanEmail(email);
    if (!validEmail(clean)) {
      setError('Enter a valid email address.');
      return;
    }
    const issue = passwordIssue(password, confirm);
    if (issue) {
      setError(issue);
      return;
    }
    const supabase = browserSupabase(supabaseUrl, supabaseKey);
    if (!supabase) {
      setError('Accounts are not configured yet.');
      return;
    }
    setBusy(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: clean,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      if (signUpError) {
        setError(authErrorMessage(signUpError));
        return;
      }
      try {
        localStorage.setItem('synth-last-email', clean);
      } catch {
        // Local storage is optional.
      }
      if (data?.session) {
        router.replace(next);
        router.refresh();
        return;
      }
      if (Array.isArray(data?.user?.identities) && data.user.identities.length === 0) {
        setError('This email may already have an account. Log in, or request a sign-in code.');
        return;
      }
      router.push(`/confirm?email=${encodeURIComponent(clean)}&next=${encodeURIComponent(next)}&type=signup&sent=1`);
    } catch {
      setError('Could not reach the account service. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <div className="auth-form-head">
        <h2>Create your account</h2>
        <p>Start with your email. We will send a 6-digit code to confirm it.</p>
      </div>
      {error && <p className="auth-error" role="alert">{error}</p>}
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
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          minLength={8}
        />
      </label>
      <label className="auth-field">
        <span>Confirm password</span>
        <input
          type="password"
          name="confirm"
          autoComplete="new-password"
          placeholder="Type it again"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          required
          minLength={8}
        />
      </label>
      <button type="submit" className="primary auth-submit" disabled={busy}>
        {busy ? 'Creating account…' : 'Create account'}
      </button>
      <p className="auth-fine">Do not enter confidential data. SYNTH logs requests and ratings to improve answers.</p>
      <p className="auth-switch">
        Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`}>Log in</Link>
      </p>
    </form>
  );
}
