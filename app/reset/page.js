import AuthShell from '../../components/auth/AuthShell';
import ResetForm from '../../components/auth/ResetForm';
import SetupNotice from '../../components/auth/SetupNotice';
import { supabaseConfig } from '../../lib/supabase/config';
import { safeNextPath } from '../../lib/supabase/redirect';

export const metadata = { title: 'Reset password · SYNTH' };
export const dynamic = 'force-dynamic';

export default async function ResetPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNextPath(params?.next);
  const email = typeof params?.email === 'string' ? params.email : '';
  const step = params?.step === 'password' ? 'password' : '';
  const config = supabaseConfig();
  return (
    <AuthShell
      kicker="Account recovery"
      title="Get back into your workspace."
      subtitle="Request a reset code by email, then choose a new password. Your saved workspace destination stays with you."
    >
      {config
        ? <ResetForm supabaseUrl={config.url} supabaseKey={config.key} next={next} initialEmail={email} step={step} />
        : <SetupNotice />}
    </AuthShell>
  );
}
