// Server helpers for the saved chats and projects routes. Row Level Security still checks
// the user on every query; these helpers only reject missing sessions and bad bodies.
import { NextResponse } from 'next/server';
import { createSupabaseRouteClient } from './supabase/server';
import { requestOriginOk } from './skills-identity';

export function send(route, body, status = 200) {
  const response = NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  return route ? route.apply(response) : response;
}

export async function authSaved(request) {
  const route = createSupabaseRouteClient(request);
  if (!route) return { response: NextResponse.json({ error: 'auth_unavailable' }, { status: 503 }) };
  try {
    const { data, error } = await route.supabase.auth.getUser();
    if (error || !data?.user) return { response: send(route, { error: 'auth_required' }, 401) };
    return { route, user: data.user, supabase: route.supabase };
  } catch {
    return { response: send(route, { error: 'auth_required' }, 401) };
  }
}

export function originRejected(request, route) {
  if (requestOriginOk(request)) return null;
  return send(route, { error: 'This request came from another site. Reload the page and try again.' }, 403);
}

export async function readSavedBody(request, maxBytes) {
  let raw = '';
  try { raw = await request.text(); } catch { return { error: 'The save data could not be read.', status: 400 }; }
  if (raw.length > maxBytes) return { error: 'This item is too large to save.', status: 413 };
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { return { error: 'The save data is not valid JSON.', status: 400 }; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'The save data is not valid.', status: 400 };
  return { body };
}

export function toChat(row) {
  return {
    id: row.id,
    title: row.title,
    messages: Array.isArray(row.messages) ? row.messages : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function chatSummary(row) {
  return { id: row.id, title: row.title, createdAt: row.created_at, updatedAt: row.updated_at };
}

export function toProject(row) {
  return {
    id: row.id,
    title: row.title,
    language: row.language,
    files: row.files && typeof row.files === 'object' ? row.files : {},
    dirs: Array.isArray(row.dirs) ? row.dirs : [],
    history: Array.isArray(row.history) ? row.history : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function projectSummary(row) {
  return { id: row.id, title: row.title, language: row.language, createdAt: row.created_at, updatedAt: row.updated_at };
}
