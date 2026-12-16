import AuthShell from '../../components/auth/AuthShell';
import SignupForm from '../../components/auth/SignupForm';
import SetupNotice from '../../components/auth/SetupNotice';
import { supabaseConfig } from '../../lib/supabase/config';
import { safeNextPath } from '../../lib/supabase/redirect';

export const metadata = { title: 'Create account · SYNTH' };
export const dynamic = 'force-dynamic';

export default async function SignupPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNextPath(params?.next);
  const email = typeof params?.email === 'string' ? params.email : '';
  const config = supabaseConfig();
  return (
    <AuthShell
      kicker="SYNTH account"
      title="Your workspace starts here."
      subtitle="Create one account for SYNTH ASSISTANT and SYNTHCODE. Confirm your email with a short code, then go straight to the workspace."
    >
      {config
        ? <SignupForm supabaseUrl={config.url} supabaseKey={config.key} next={next} initialEmail={email} />
        : <SetupNotice />}
    </AuthShell>
  );
}
