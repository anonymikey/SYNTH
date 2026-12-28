// Who owns a skill. Skills are stored on the server only; the browser keeps an opaque id.
// There is one workspace for now, chosen by the owner with SYNTH_WORKSPACE_ID.
import { randomBytes } from 'node:crypto';

export const SKILLS_COOKIE = 'synth_skills_user';
const ID_PATTERN = /^[A-Za-z0-9_-]{20,100}$/;

export function workspaceId() {
  const raw = String(process.env.SYNTH_WORKSPACE_ID || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  return raw;
}

// A missing or empty workspace id is never replaced with a default.
export function workspaceConfigured() {
  return Boolean(workspaceId());
}

export function readSkillsUser(request) {
  const header = request?.headers?.get?.('cookie') || '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() !== SKILLS_COOKIE) continue;
    const value = part.slice(index + 1).trim();
    return ID_PATTERN.test(value) ? value : '';
  }
  return '';
}

export function newSkillsUser() {
  return randomBytes(32).toString('base64url');
}

export function skillsCookie(id) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SKILLS_COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`;
}

// Personal data belongs to this browser id; workspace data belongs to the whole workspace.
export function skillOwners(request) {
  const user = readSkillsUser(request) || newSkillsUser();
  return { user, workspace: workspaceId() };
}

// A write must come from our own site. A browser always sends Origin for a cross-site POST or
// DELETE; a request without Origin (curl, a server job) carries no cookie from another site.
export function requestOriginOk(request) {
  const origin = String(request?.headers?.get?.('origin') || '').trim();
  if (!origin) return true;
  // The browser sets this header itself and a page cannot change it. It stays correct when a
  // proxy rewrites Host, which would otherwise make our own page look like another site.
  const site = String(request?.headers?.get?.('sec-fetch-site') || '').trim().toLowerCase();
  if (site === 'same-origin') return true;
  const forwarded = String(request?.headers?.get?.('x-forwarded-host') || '').split(',')[0].trim();
  const host = forwarded || String(request?.headers?.get?.('host') || '').trim();
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
