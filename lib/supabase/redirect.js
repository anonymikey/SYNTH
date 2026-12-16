// Only same-site paths are valid return destinations after sign-in.
// Auth pages and API routes are excluded so a redirect cannot loop or return JSON.
const BLOCKED_PREFIXES = ['/login', '/signup', '/confirm', '/auth', '/api'];

export function safeNextPath(value, fallback = '/app') {
  if (typeof value !== 'string') return fallback;
  const raw = value.trim();
  if (!raw || raw.length > 2000) return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  let parsed;
  try {
    parsed = new URL(raw, 'https://synth.local');
  } catch {
    return fallback;
  }
  if (parsed.origin !== 'https://synth.local') return fallback;
  const path = parsed.pathname;
  if (BLOCKED_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix + '/'))) return fallback;
  return path + parsed.search + parsed.hash;
}
