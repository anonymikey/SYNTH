import AuthShell from '../../components/auth/AuthShell';
import ConfirmForm from '../../components/auth/ConfirmForm';
import SetupNotice from '../../components/auth/SetupNotice';
import { supabaseConfig } from '../../lib/supabase/config';
import { safeNextPath } from '../../lib/supabase/redirect';

export const metadata = { title: 'Confirm email · SYNTH' };
export const dynamic = 'force-dynamic';

export default async function ConfirmPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNextPath(params?.next);
  const email = typeof params?.email === 'string' ? params.email : '';
  const type = params?.type === 'login' ? 'login' : 'signup';
  const sent = params?.sent === '1';
  const config = supabaseConfig();
  return (
    <AuthShell
      kicker="Email check"
      title="One short code, then you are in."
      subtitle="Enter the code from your inbox to confirm your email or sign in. You can request a new code if it expires."
    >
      {config
        ? <ConfirmForm supabaseUrl={config.url} supabaseKey={config.key} next={next} initialEmail={email} type={type} sent={sent} />
        : <SetupNotice />}
    </AuthShell>
  );
}
