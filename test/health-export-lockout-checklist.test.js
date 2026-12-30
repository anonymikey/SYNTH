import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const healthRoute = read('../app/api/health/route.js');
const healthPage = read('../app/health/page.js');
const healthComponent = read('../components/HealthCheck.js');
const exportRoute = read('../app/api/account/export/route.js');
const accountDeleteRoute = read('../app/api/account/route.js');
const personalization = read('../components/Personalization.js');
const adminLogin = read('../app/api/admin/login/route.js');
const checklist = read('../components/FirstRunChecklist.js');
const workspaceClient = read('../app/app/WorkspaceClient.js');

test('health endpoint checks Supabase, storage, and email config and reports an aggregate result', () => {
  assert.match(healthRoute, /export const runtime = 'nodejs'/);
  assert.match(healthRoute, /export const dynamic = 'force-dynamic'/);
  assert.match(healthRoute, /supabaseConfigured\(\)/);
  assert.match(healthRoute, /persistent/);
  assert.match(healthRoute, /emailConfigured\(\)/);
  assert.match(healthRoute, /const ok = supabase && storage && email/);
  assert.match(healthRoute, /supabase: \{ configured: supabase \}/);
  assert.match(healthRoute, /storage: \{ configured: storage, persistent: storage \}/);
  assert.match(healthRoute, /email: \{ configured: email \}/);
  assert.match(healthRoute, /checkedAt: new Date\(\)\.toISOString\(\)/);
  assert.match(healthRoute, /Cache-Control.*no-store/);
});

test('health page renders the health component with the expected metadata', () => {
  assert.match(healthPage, /import HealthCheck from '..\/..\/components\/HealthCheck'/);
  assert.match(healthPage, /title: 'SYNTH Health'/);
  assert.match(healthComponent, /fetch\('\/api\/health', \{ cache: 'no-store' \}\)/);
  for (const key of ['supabase', 'storage', 'email']) {
    assert.match(healthComponent, new RegExp(`key: '${key}'`));
  }
  assert.match(healthComponent, /status \? \(configured \? 'OK' : 'Missing'\)/);
  assert.match(healthComponent, /All checks passed\./);
  assert.match(healthComponent, /Some checks need attention\./);
});

test('account export is maintenance-gated, auth-gated, and returns owned chats, projects, and profile', () => {
  const maintenanceIndex = exportRoute.indexOf("maintenanceApiBlock('/api/account/export', request ?? null)");
  const authIndex = exportRoute.indexOf('authSaved(request)');
  assert.ok(maintenanceIndex > -1 && authIndex > maintenanceIndex, 'maintenance must be checked before auth');
  assert.match(exportRoute, /from\('chats'\)\.select\('id, title, messages, created_at, updated_at'\)\.eq\('user_id', auth\.user\.id\)/);
  assert.match(exportRoute, /from\('projects'\)\.select\('id, title, language, files, dirs, history, created_at, updated_at'\)\.eq\('user_id', auth\.user\.id\)/);
  assert.match(exportRoute, /from\('profiles'\)\.select\('display_name, avatar_url'\)\.eq\('id', auth\.user\.id\)\.maybeSingle\(\)/);
  assert.match(exportRoute, /exportedAt: new Date\(\)\.toISOString\(\)/);
  assert.match(exportRoute, /account: \{ id: auth\.user\.id, email: auth\.user\.email \|\| '' \}/);
  assert.match(exportRoute, /profile: profileRes\.data \|\| null/);
  assert.match(exportRoute, /chats: Array\.isArray\(chatsRes\.data\) \? chatsRes\.data : \[\]/);
  assert.match(exportRoute, /projects: Array\.isArray\(projectsRes\.data\) \? projectsRes\.data : \[\]/);
  assert.match(exportRoute, /Your account data could not be exported\. Try again\./);
});

test('Personalization exposes account export and a delayed, confirmed delete action', () => {
  assert.match(personalization, /async function exportAccount\(\)/);
  assert.match(personalization, /fetch\('\/api\/account\/export', \{ cache: 'no-store' \}\)/);
  assert.match(personalization, /link\.download = 'synth-account-export\.json'/);
  assert.match(personalization, /Export account data/);
  assert.match(personalization, /exportBusy \? 'Exporting…' : 'Export account data'/);
  assert.match(personalization, /const \[exportError, setExportError\] = useState\(''\)/);
  assert.match(personalization, /setExportError\(error instanceof Error \? error\.message : 'Your account data could not be exported\.'\)/);
  const exportButtonIndex = personalization.indexOf("{exportBusy ? 'Exporting…' : 'Export account data'}");
  const exportErrorIndex = personalization.indexOf('{exportError && <p className="settings-wallpaper-error" role="alert">{exportError}</p>}');
  assert.ok(exportButtonIndex > -1 && exportErrorIndex > exportButtonIndex, 'export error must render right after the Export button');
  assert.match(personalization, /const \[deleteDelay, setDeleteDelay\] = useState\(3\)/);
  assert.match(personalization, /if \(deleteDelay > 0\) \{ setDeleteError\('Please wait a moment before deleting\.'\); return; \}/);
  assert.match(personalization, /await new Promise\(\(resolve\) => setTimeout\(resolve, 1000\)\)/);
  assert.match(personalization, /deleteDelay > 0 \? `Wait \$\{deleteDelay\}s` : 'Delete account'/);
  assert.match(personalization, /disabled=\{deleteBusy \|\| deleteDelay > 0 \|\| deleteConfirm\.trim\(\)\.toUpperCase\(\) !== 'DELETE'\}/);
});

test('admin login has per-IP rate limiting, a five-failure lockout, and a short failure delay', () => {
  assert.match(adminLogin, /const FAIL_LIMIT = 5/);
  assert.match(adminLogin, /const LOCKOUT_SECONDS = 15 \* 60/);
  assert.match(adminLogin, /mediaRateLimit\(req, 'admin-login', 20\)/);
  assert.match(adminLogin, /status: 429/);
  assert.match(adminLogin, /Retry-After.*3600/);
  assert.match(adminLogin, /getTemp\(lockKey\)/);
  assert.match(adminLogin, /status: 423/);
  assert.match(adminLogin, /Retry-After.*String\(LOCKOUT_SECONDS\)/);
  assert.match(adminLogin, /hincrExpiring\(failKey, 'count', 1, LOCKOUT_SECONDS\)/);
  assert.match(adminLogin, /Number\(fails\) >= FAIL_LIMIT/);
  assert.match(adminLogin, /putTemp\(lockKey, true, LOCKOUT_SECONDS\)/);
  assert.match(adminLogin, /setTimeout\(r, 800\)/);
  assert.match(adminLogin, /putTemp\(failKey, 0, 1\)/);
  assert.match(adminLogin, /await cookies\(\)/);
  assert.match(adminLogin, /timingSafeEqual/);
  assert.match(adminLogin, /status: 500/);
});

test('first-run checklist stores progress, opens once, and exposes common aliases', () => {
  assert.match(checklist, /const STORAGE_KEY = 'synth-first-run-checklist-v1'/);
  assert.match(checklist, /localStorage\.getItem\('synth-first-run-seen'\) !== '1'/);
  assert.match(checklist, /localStorage\.setItem\(STORAGE_KEY, JSON\.stringify\(next\)\)/);
  assert.match(checklist, /localStorage\.setItem\('synth-first-run-seen', '1'\)/);
  assert.match(checklist, /completed = ITEMS\.filter\(\(item\) => done\[item\.id\]\)\.length/);
  assert.match(checklist, /role="region" aria-label="First-run checklist"/);
  assert.match(checklist, /onOpenSettings && \(/);
  assert.match(checklist, /onOpenSettings\('personalization'\)/);
  assert.match(checklist, /export \{ default as OnboardingChecklist \}/);
  assert.match(checklist, /export \{ default as FirstRunGuide \}/);
  for (const id of ['chat', 'project', 'settings', 'export']) {
    assert.match(checklist, new RegExp(`id: '${id}'`));
  }
});

test('the first-run checklist is mounted on the workspace page', () => {
  assert.match(workspaceClient, /import FirstRunChecklist from '..\/..\/components\/FirstRunChecklist'/);
  assert.match(workspaceClient, /<FirstRunChecklist onOpenSettings=\{openSettings\} \/>/);
});
