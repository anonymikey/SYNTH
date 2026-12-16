// Public Supabase configuration. The anon/publishable key is safe for the browser.
// Never put the service-role key in these variables.
export function supabaseConfig() {
  const url = String(
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '',
  ).trim().replace(/\/+$/, '');
  const key = String(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    '',
  ).trim();
  if (!/^https:\/\/[^\s/]+$/i.test(url) || !key) return null;
  return { url, key };
}

export function supabaseConfigured() {
  return Boolean(supabaseConfig());
}
