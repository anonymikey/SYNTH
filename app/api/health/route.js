import { supabaseConfigured } from '../../../lib/supabase/config.js';
import { persistent } from '../../../lib/db.js';
import { emailConfigured } from '../../../lib/email.js';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

export async function GET() {
  const supabase = Boolean(supabaseConfigured());
  const storage = Boolean(persistent);
  const email = Boolean(emailConfigured());
  const ok = supabase && storage && email;
  return Response.json(
    {
      ok,
      supabase: { configured: supabase },
      storage: { configured: storage, persistent: storage },
      email: { configured: email },
      checkedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}