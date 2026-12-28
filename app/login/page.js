import AuthShell from '../../components/auth/AuthShell';
import LoginForm from '../../components/auth/LoginForm';
import SetupNotice from '../../components/auth/SetupNotice';
import { supabaseConfig } from '../../lib/supabase/config';
import { safeNextPath } from '../../lib/supabase/redirect';

export const metadata = { title: 'Log in · SYNTH' };
export const dynamic = 'force-dynamic';

function noticeFor(params) {
  if (params?.logged_out === '1') return 'You are signed out. Use your password or email a sign-in code.';
  if (params?.reset === 'success') return 'Your password was updated. Sign in with your new password.';
  if (params?.error === 'link') return 'That email link is invalid or expired. Request a new code and try again.';
  if (params?.error === 'social') return 'Social sign-in did not finish. Try again, or use your email and password.';
  if (params?.error === 'unavailable') return 'Sign-in is temporarily unavailable. Try again later.';
  return '';
}

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNextPath(params?.next);
  const email = typeof params?.email === 'string' ? params.email : '';
  const config = supabaseConfig();
  return (
    <AuthShell
      kicker="Welcome back"
      title="Pick up where you left off."
      subtitle="Sign in with your password, or ask for a one-time code by email. Your workspace opens after the account check."
    >
      {config
        ? <LoginForm supabaseUrl={config.url} supabaseKey={config.key} next={next} initialEmail={email} notice={noticeFor(params)} />
        : <SetupNotice />}
    </AuthShell>
  );
}
