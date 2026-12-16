import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { safeNextPath } from '../lib/supabase/redirect.js';
import { supabaseConfig } from '../lib/supabase/config.js';
import { authErrorMessage, cleanEmail, passwordIssue, validEmail } from '../lib/supabase/auth-messages.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('safeNextPath keeps workspace destinations and rejects unsafe or looping targets', () => {
  assert.equal(safeNextPath('/app'), '/app');
  assert.equal(safeNextPath('/app?tab=build&q=make%20a%20page'), '/app?tab=build&q=make%20a%20page');
  assert.equal(safeNextPath('/reset?step=password&next=%2Fapp'), '/reset?step=password&next=%2Fapp');
  assert.equal(safeNextPath('https://evil.example/app'), '/app');
  assert.equal(safeNextPath('//evil.example/app'), '/app');
  assert.equal(safeNextPath('/\\evil.example'), '/app');
  assert.equal(safeNextPath('/login'), '/app');
  assert.equal(safeNextPath('/signup?next=/app'), '/app');
  assert.equal(safeNextPath('/confirm'), '/app');
  assert.equal(safeNextPath('/api/chat'), '/app');
  assert.equal(safeNextPath('/app\nSet-Cookie: x=1'), '/app');
  assert.equal(safeNextPath('', '/app'), '/app');
});

test('supabaseConfig reads the existing Vercel names and the public aliases', () => {
  const names = [
    'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY',
    'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  ];
  const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    for (const name of names) delete process.env[name];
    assert.equal(supabaseConfig(), null);
    process.env.SUPABASE_URL = 'https://example.supabase.co/';
    process.env.SUPABASE_ANON_KEY = 'anon-key';
    assert.deepEqual(supabaseConfig(), { url: 'https://example.supabase.co', key: 'anon-key' });
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://public.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'public-key';
    assert.deepEqual(supabaseConfig(), { url: 'https://public.supabase.co', key: 'public-key' });
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://insecure.example';
    assert.equal(supabaseConfig(), null);
  } finally {
    for (const name of names) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  }
});

test('account input checks and error messages are clear and bounded', () => {
  assert.equal(validEmail(' Person@Example.com '), true);
  assert.equal(cleanEmail(' Person@Example.com '), 'person@example.com');
  assert.equal(validEmail('not-an-email'), false);
  assert.match(passwordIssue('short', 'short'), /8 characters/);
  assert.match(passwordIssue('long-enough', 'different'), /do not match/);
  assert.equal(passwordIssue('long-enough', 'long-enough'), '');
  assert.match(authErrorMessage({ code: 'invalid_credentials' }), /do not match/);
  assert.match(authErrorMessage({ message: 'Email not confirmed' }), /Confirm your email/);
  assert.match(authErrorMessage({ message: 'Failed to fetch' }), /Could not reach/);
  assert.equal(authErrorMessage({ message: 'unknown' }, 'Try again.'), 'Try again.');
});

test('the workspace gate protects /app and workspace APIs while keeping public routes open', () => {
  const middleware = read('../middleware.js');
  assert.match(middleware, /pathname === '\/app'/);
  assert.match(middleware, /\/signup\?next=/);
  assert.match(middleware, /auth_required/);
  assert.match(middleware, /auth_unavailable/);
  for (const prefix of ['/api/chat', '/api/image', '/api/transcribe', '/api/log', '/api/feedback', '/api/share', '/api/plugins', '/api/skills', '/api/design-systems', '/api/connections', '/api/integrations/github']) {
    assert.ok(middleware.includes(`'${prefix}'`), prefix);
  }
  assert.doesNotMatch(middleware, /'\/api\/status'|'\/api\/contact'|'\/api\/subscribe'|'\/api\/unsubscribe'|'\/api\/admin'/);
});

test('the account schema enables RLS and creates one profile per auth user', () => {
  const sql = read('../supabase/migrations/0001_accounts.sql');
  assert.match(sql, /create table if not exists public\.profiles/);
  assert.match(sql, /alter table public\.profiles enable row level security/);
  assert.match(sql, /alter table public\.profiles force row level security/);
  assert.match(sql, /using \(auth\.uid\(\) = id\)/);
  assert.match(sql, /with check \(auth\.uid\(\) = id\)/);
  assert.match(sql, /create trigger on_auth_user_created/);
  assert.match(sql, /security definer/);
  assert.doesNotMatch(sql, /create table.*(?:chats|projects)/i, 'chat and project tables are Phase 2');
});

test('auth pages and routes exist for signup, login, confirmation, reset and sign-out', () => {
  for (const path of [
    '../app/signup/page.js',
    '../app/login/page.js',
    '../app/confirm/page.js',
    '../app/reset/page.js',
    '../app/auth/callback/route.js',
    '../app/auth/signout/route.js',
    '../app/app/page.js',
  ]) assert.ok(read(path).length > 0, path);
  const signup = read('../components/auth/SignupForm.js');
  const login = read('../components/auth/LoginForm.js');
  const confirm = read('../components/auth/ConfirmForm.js');
  const reset = read('../components/auth/ResetForm.js');
  assert.match(signup, /signUp\(/);
  assert.match(signup, /\/confirm\?email=/);
  assert.match(login, /signInWithPassword\(/);
  assert.match(login, /signInWithOtp\(/);
  assert.match(confirm, /verifyOtp\(/);
  assert.match(confirm, /resend\(/);
  assert.match(reset, /resetPasswordForEmail\(/);
  assert.match(reset, /updateUser\(\{ password \}\)/);
  assert.match(reset, /setStage\('password'\);\s*setError\(authErrorMessage\(updateError\)\)/);
  assert.match(read('../components/WorkspaceSidebar.js'), /action="\/auth\/signout"/);
  const signout = read('../app/auth/signout/route.js');
  assert.match(signout, /scope: 'local'/);
  assert.match(signout, /-auth-token/);
  assert.match(signout, /maxAge: 0/);
});
