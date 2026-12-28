import { isAdmin, ownerConfigured } from '../../../lib/auth.js';
import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { persistent } from '../../../lib/db.js';
import { deleteSkill, listSkills, saveSkill } from '../../../lib/skill-store.js';
import { SKILL_SCOPES } from '../../../lib/skills.js';
import { allowSkillRequest } from '../../../lib/skills-rate.js';
import { readSkillsUser, requestOriginOk, skillsCookie, skillOwners, workspaceConfigured } from '../../../lib/skills-identity.js';

export const dynamic = 'force-dynamic';

const MAX_BODY = 60000;
const CROSS_SITE = 'This request came from another site. Reload the page and try again.';

function reply(body, status = 200, cookie, headers = {}) {
  return Response.json(body, { status, headers: { ...(cookie ? { 'Set-Cookie': cookie } : {}), ...headers } });
}

function ownersFor(request) {
  const owners = skillOwners(request);
  return { ...owners, cookie: readSkillsUser(request) ? undefined : skillsCookie(owners.user) };
}

function tooMany(gate, cookie) {
  return reply(
    { ok: false, error: 'Too many skill requests. Wait a minute and try again.' },
    429,
    cookie,
    { 'Retry-After': String(gate.retryAfter) },
  );
}

export async function GET(request) {
  const __maint = await maintenanceApiBlock('/api/skills', request ?? null);
  if (__maint) return __maint;
  try {
    const owners = ownersFor(request);
    const gate = await allowSkillRequest(owners.user, 'read');
    if (!gate.ok) return tooMany(gate, owners.cookie);
    const [personal, workspace] = await Promise.all([
      listSkills('personal', owners.user),
      workspaceConfigured() ? listSkills('workspace', owners.workspace) : Promise.resolve([]),
    ]);
    return reply(
      { ok: true, skills: [...workspace, ...personal], personal, workspace, canManageWorkspace: (await isAdmin(request)), ownerConfigured: ownerConfigured(), persistent },
      200,
      owners.cookie,
    );
  } catch {
    return reply({ ok: false, error: 'Skills could not be loaded. Try again.' }, 500);
  }
}

export async function POST(request) {
  const __maint = await maintenanceApiBlock('/api/skills', request ?? null);
  if (__maint) return __maint;
  if (!requestOriginOk(request)) return reply({ ok: false, error: CROSS_SITE }, 403);
  let raw = '';
  try { raw = await request.text(); } catch { return reply({ ok: false, error: 'The skill could not be read.' }, 400); }
  if (raw.length > MAX_BODY) return reply({ ok: false, error: 'That skill is too large.' }, 413);
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { return reply({ ok: false, error: 'The skill data is not valid JSON.' }, 400); }
  const topLevel = SKILL_SCOPES.includes(body?.scope) ? body.scope : null;
  const skillLevel = SKILL_SCOPES.includes(body?.skill?.scope) ? body.skill.scope : null;
  const scope = (topLevel === 'workspace' || skillLevel === 'workspace') ? 'workspace' : 'personal';
  if (scope === 'workspace' && !(await isAdmin(request))) {
    return reply({ ok: false, error: 'Only the workspace owner can change a workspace skill.' }, 403);
  }
  const owners = ownersFor(request);
  const gate = await allowSkillRequest(owners.user, 'write');
  if (!gate.ok) return tooMany(gate, owners.cookie);
  // An imported file is always created off, whatever the browser says.
  const skill = { ...(body?.skill || {}), scope };
  if (body?.imported === true) { skill.enabled = false; skill.needsReview = true; }
  try {
    const result = await saveSkill(skill, {
      scope,
      owner: scope === 'workspace' ? owners.workspace : owners.user,
      baseVersion: Number.isInteger(body?.baseVersion) ? body.baseVersion : undefined,
    });
    if (!result.ok) {
      return reply({ ok: false, error: result.error, conflict: Boolean(result.conflict) }, result.status || 400, owners.cookie);
    }
    return reply({ ok: true, skill: result.skill }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'The skill could not be saved. Try again.' }, 500, owners.cookie);
  }
}

export async function DELETE(request) {
  const __maint = await maintenanceApiBlock('/api/skills', request ?? null);
  if (__maint) return __maint;
  if (!requestOriginOk(request)) return reply({ ok: false, error: CROSS_SITE }, 403);
  const url = new URL(request.url);
  const id = url.searchParams.get('id') || '';
  const asked = url.searchParams.get('scope') || 'personal';
  const scope = SKILL_SCOPES.includes(asked) ? asked : 'personal';
  if (scope === 'workspace' && !(await isAdmin(request))) {
    return reply({ ok: false, error: 'Only the workspace owner can change a workspace skill.' }, 403);
  }
  const owners = ownersFor(request);
  const gate = await allowSkillRequest(owners.user, 'write');
  if (!gate.ok) return tooMany(gate, owners.cookie);
  try {
    const result = await deleteSkill(id, { scope, owner: scope === 'workspace' ? owners.workspace : owners.user });
    if (!result.ok) return reply({ ok: false, error: result.error }, result.status || 400, owners.cookie);
    return reply({ ok: true, deleted: result.deleted }, 200, owners.cookie);
  } catch {
    return reply({ ok: false, error: 'The skill could not be removed. Try again.' }, 500, owners.cookie);
  }
}
