import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { authSaved, originRejected, readSavedBody, send, projectSummary, toProject } from '../../../lib/saved-api';
import { MAX_PROJECT_BYTES, normalizeProjectInput } from '../../../lib/saved-items';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TABLE = 'projects';

export async function GET(request) {
  const blocked = await maintenanceApiBlock('/api/projects', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  try {
    const { data, error } = await auth.supabase
      .from(TABLE)
      .select('id, title, language, created_at, updated_at')
      .order('updated_at', { ascending: false })
      .limit(50);
    if (error) return send(auth.route, { error: 'Projects could not be loaded. Try again.' }, 500);
    return send(auth.route, { projects: (data || []).map(projectSummary) });
  } catch {
    return send(auth.route, { error: 'Projects could not be loaded. Try again.' }, 500);
  }
}

export async function POST(request) {
  const blocked = await maintenanceApiBlock('/api/projects', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  const rejected = originRejected(request, auth.route);
  if (rejected) return rejected;
  const read = await readSavedBody(request, MAX_PROJECT_BYTES * 2);
  if (read.error) return send(auth.route, { error: read.error }, read.status);
  const checked = normalizeProjectInput(read.body);
  if (!checked.ok) return send(auth.route, { error: checked.error }, checked.status);
  try {
    const { data, error } = await auth.supabase
      .from(TABLE)
      .insert({ user_id: auth.user.id, ...checked.value })
      .select('id, title, language, files, dirs, history, created_at, updated_at')
      .single();
    if (error || !data) return send(auth.route, { error: 'The project could not be saved. Try again.' }, 500);
    return send(auth.route, { project: toProject(data) }, 201);
  } catch {
    return send(auth.route, { error: 'The project could not be saved. Try again.' }, 500);
  }
}
