'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { browserSupabase } from '../../lib/supabase/browser';
import { authErrorMessage, cleanEmail, passwordIssue, validEmail } from '../../lib/supabase/auth-messages';

export default function ResetForm({ supabaseUrl, supabaseKey, next, initialEmail = '', step = '' }) {
  const router = useRouter();
  const [stage, setStage] = useState(step === 'password' ? 'checking' : initialEmail ? 'code' : 'request');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    let active = true;
    async function checkSession() {
      const supabase = browserSupabase(supabaseUrl, supabaseKey);
      if (!supabase) {
        if (active) setStage('request');
        return;
      }
      if (step !== 'password') {
        if (active) setStage(initialEmail ? 'code' : 'request');
        return;
      }
      try {
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        if (data?.session) {
          setStage('password');
          return;
        }
      } catch {
        // Fall through to the code request form.
      }
      if (!active) return;
      setStage(initialEmail ? 'code' : 'request');
      setInfo('Open the reset link from your email, or request a new code.');
    }
    checkSession();
    return () => { active = false; };
  }, [step, initialEmail, supabaseUrl, supabaseKey]);

  function resetRedirect() {
    const resetNext = `/reset?step=password&next=${encodeURIComponent(next)}`;
    return `${window.location.origin}/auth/callback?next=${encodeURIComponent(resetNext)}`;
  }

  async function requestCode(event) {
    event.preventDefault();
    setError('');
    setInfo('');
    const clean = cleanEmail(email);
    if (!validEmail(clean)) {
      setError('Enter a valid email address.');
      return;
    }
    const supabase = browserSupabase(supabaseUrl, supabaseKey);
    if (!supabase) {
      setError('Accounts are not configured yet.');
      return;
    }
    setBusy('request');
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(clean, {
        redirectTo: resetRedirect(),
      });
      if (resetError) {
        setError(authErrorMessage(resetError));
        return;
      }
      setEmail(clean);
      setStage('code');
      setInfo(`We sent a reset code to ${clean}. Enter it below, or use the link in the email.`);
    } catch {
      setError('Could not reach the account service. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  }

  async function updateWithCode(event) {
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
    setBusy('update');
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: clean,
        token: code.trim(),
        type: 'recovery',
      });
      if (verifyError) {
        setError(authErrorMessage(verifyError));
        return;
      }
      // The code is consumed. Move to the password step so a retry does not reuse it.
      try {
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) {
          setStage('password');
          setError(authErrorMessage(updateError));
          return;
        }
      } catch {
        setStage('password');
        setError('Could not reach the account service. Check your connection and try again.');
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError('Could not reach the account service. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  }

  async function updateWithSession(event) {
    event.preventDefault();
    setError('');
    setInfo('');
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
    setBusy('update');
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(authErrorMessage(updateError));
        return;
      }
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
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(clean, {
        redirectTo: resetRedirect(),
      });
      if (resetError) {
        setError(authErrorMessage(resetError));
        return;
      }
      setInfo(`A new reset code was sent to ${clean}. Check your inbox and spam folder.`);
    } catch {
      setError('Could not reach the account service. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  }

  if (stage === 'checking') {
    return (
      <div className="auth-form">
        <div className="auth-form-head">
          <h2>Checking your reset link</h2>
          <p>One moment while we confirm the link.</p>
        </div>
      </div>
    );
  }

  if (stage === 'request') {
    return (
      <form className="auth-form" onSubmit={requestCode} noValidate>
        <div className="auth-form-head">
          <h2>Reset your password</h2>
          <p>Enter your email and we will send a reset code.</p>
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
        <button type="submit" className="primary auth-submit" disabled={Boolean(busy)}>
          {busy === 'request' ? 'Sending reset code…' : 'Send reset code'}
        </button>
        <p className="auth-switch">
          Remembered it? <Link href={`/login?next=${encodeURIComponent(next)}`}>Back to log in</Link>
        </p>
      </form>
    );
  }

  if (stage === 'password') {
    return (
      <form className="auth-form" onSubmit={updateWithSession} noValidate>
        <div className="auth-form-head">
          <h2>Choose a new password</h2>
          <p>Your reset link is confirmed. Set a new password to continue.</p>
        </div>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <label className="auth-field">
          <span>New password</span>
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
          <span>Confirm new password</span>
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
        <button type="submit" className="primary auth-submit" disabled={Boolean(busy)}>
          {busy === 'update' ? 'Updating password…' : 'Update password'}
        </button>
        <p className="auth-switch">
          <Link href={`/login?next=${encodeURIComponent(next)}`}>Back to log in</Link>
        </p>
      </form>
    );
  }

  return (
    <form className="auth-form" onSubmit={updateWithCode} noValidate>
      <div className="auth-form-head">
        <h2>Enter your reset code</h2>
        <p>Enter the code from your email and choose a new password.</p>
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
        <span>6-digit reset code</span>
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
      <label className="auth-field">
        <span>New password</span>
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
        <span>Confirm new password</span>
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
      <button type="submit" className="primary auth-submit" disabled={Boolean(busy)}>
        {busy === 'update' ? 'Updating password…' : 'Update password'}
      </button>
      <button type="button" className="auth-secondary" onClick={resend} disabled={Boolean(busy)}>
        {busy === 'resend' ? 'Sending a new code…' : 'Send a new code'}
      </button>
      <p className="auth-switch">
        Remembered it? <Link href={`/login?next=${encodeURIComponent(next)}`}>Back to log in</Link>
      </p>
    </form>
  );
}
