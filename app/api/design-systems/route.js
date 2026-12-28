import { isAdmin, ownerConfigured } from '../../../lib/auth.js';
import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { persistent } from '../../../lib/db.js';
import { deleteDesignSystem, listDesignSystems, saveDesignSystem, setDefaultDesignSystem } from '../../../lib/design-store.js';
import { allowDesignRequest } from '../../../lib/skills-rate.js';
import { readSkillsUser, requestOriginOk, skillsCookie, skillOwners, workspaceConfigured } from '../../../lib/skills-identity.js';

export const dynamic = 'force-dynamic';

const MAX_BODY = 60000;
const CROSS_SITE = 'This request came from another site. Reload the page and try again.';
const OWNER_ONLY = 'Only the workspace owner can change a workspace design system.';

function reply(body, status = 200, cookie, headers = {}) {
  return Response.json(body, { status, headers: { ...(cookie ? { 'Set-Cookie': cookie } : {}), ...headers } });
}

function ownersFor(request) {
  const owners = skillOwners(request);
  return { ...owners, cookie: readSkillsUser(request) ? undefined : skillsCookie(owners.user) };
}

function tooMany(gate, cookie) {
  return reply(
    { ok: false, error: 'Too many design system requests. Wait a minute and try again.' },
    429,
    cookie,
    { 'Retry-After': String(gate.retryAfter) },
  );
}

export async function GET(request) {
  const __maint = await maintenanceApiBlock('/api/design-systems', request ?? null);
  if (__maint) return __maint;
  try {
    const owners = ownersFor(request);
    const gate = await allowDesignRequest(owners.user, 'read');
    if (!gate.ok) return tooMany(gate, owners.cookie);
    const [personal, workspace] = await Promise.all([
      listDesignSystems('personal', owners.user),
      workspaceConfigured() ? listDesignSystems('workspace', owners.workspace) : Promise.resolve([]),
    ]);
    return reply({
      ok: true,
      systems: [...workspace, ...personal],
      personal,
      workspace,
      defaults: {
        personal: personal.find((item) => item.isDefault)?.id || '',
        workspace: workspace.find((item) => item.isDefault)?.id || '',
      },
      canManageWorkspace: (await isAdmin(request)),
      ownerConfigured: ownerConfigured(),
      persistent,
    }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'Design systems could not be loaded. Try again.' }, 500);
  }
}

export async function POST(request) {
  const __maint = await maintenanceApiBlock('/api/design-systems', request ?? null);
  if (__maint) return __maint;
  if (!requestOriginOk(request)) return reply({ ok: false, error: CROSS_SITE }, 403);
  let raw = '';
  try { raw = await request.text(); } catch { return reply({ ok: false, error: 'The design system could not be read.' }, 400); }
  if (raw.length > MAX_BODY) return reply({ ok: false, error: 'That design system is too large.' }, 413);
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { return reply({ ok: false, error: 'The design system data is not valid JSON.' }, 400); }
  const scope = (body?.scope === 'workspace' || body?.system?.scope === 'workspace') ? 'workspace' : 'personal';
  if (scope === 'workspace' && !(await isAdmin(request))) return reply({ ok: false, error: OWNER_ONLY }, 403);
  const owners = ownersFor(request);
  const gate = await allowDesignRequest(owners.user, 'write');
  if (!gate.ok) return tooMany(gate, owners.cookie);
  const owner = scope === 'workspace' ? owners.workspace : owners.user;
  try {
    if (body?.setDefault === true) {
      const result = await setDefaultDesignSystem(String(body?.id || ''), { scope, owner });
      if (!result.ok) return reply({ ok: false, error: result.error }, result.status || 400, owners.cookie);
      return reply({ ok: true, defaultId: result.defaultId }, 200, owners.cookie);
    }
    const result = await saveDesignSystem({ ...(body?.system || {}), scope }, {
      scope,
      owner,
      baseVersion: Number.isInteger(body?.baseVersion) ? body.baseVersion : undefined,
    });
    if (!result.ok) {
      return reply({ ok: false, error: result.error, conflict: Boolean(result.conflict) }, result.status || 400, owners.cookie);
    }
    return reply({ ok: true, system: result.system }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'The design system could not be saved. Try again.' }, 500, owners.cookie);
  }
}

export async function DELETE(request) {
  const __maint = await maintenanceApiBlock('/api/design-systems', request ?? null);
  if (__maint) return __maint;
  if (!requestOriginOk(request)) return reply({ ok: false, error: CROSS_SITE }, 403);
  const url = new URL(request.url);
  const id = url.searchParams.get('id') || '';
  const scope = url.searchParams.get('scope') === 'workspace' ? 'workspace' : 'personal';
  if (scope === 'workspace' && !(await isAdmin(request))) return reply({ ok: false, error: OWNER_ONLY }, 403);
  const owners = ownersFor(request);
  const gate = await allowDesignRequest(owners.user, 'write');
  if (!gate.ok) return tooMany(gate, owners.cookie);
  try {
    const result = await deleteDesignSystem(id, { scope, owner: scope === 'workspace' ? owners.workspace : owners.user });
    if (!result.ok) return reply({ ok: false, error: result.error }, result.status || 400, owners.cookie);
    return reply({ ok: true, deleted: result.deleted }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'The design system could not be removed. Try again.' }, 500, owners.cookie);
  }
}
