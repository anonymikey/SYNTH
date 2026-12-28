import Landing from '../components/landing/Landing';
import { supabaseConfig } from '../lib/supabase/config';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const metadata = { title: 'SYNTH: think, build, evolve', description: 'Ask with SYNTH ASSISTANT, preview Web and TypeScript projects, or export Python, Rust, Go, C++ and Node.js backend source with SYNTHCODE.' };
export default function Page() {
  const config = supabaseConfig();
  return <Landing supabaseUrl={config?.url} supabaseKey={config?.key} />;
}
