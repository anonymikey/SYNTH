import HealthCheck from '../../components/HealthCheck';

export const metadata = {
  title: 'SYNTH Health',
  description: 'Configuration checks for Supabase, storage, and email.',
};

export default function HealthPage() {
  return <HealthCheck />;
}