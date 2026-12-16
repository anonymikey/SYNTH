import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
import { authSaved, originRejected, readSavedBody, send, toProject } from '../../../../lib/saved-api';
import { MAX_PROJECT_BYTES, normalizeProjectInput, validSavedId } from '../../../../lib/saved-items';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TABLE = 'projects';
const COLUMNS = 'id, title, language, files, dirs, history, created_at, updated_at';

export async function GET(request, { params }) {
  const blocked = await maintenanceApiBlock('/api/projects', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  if (!validSavedId(id)) return send(auth.route, { error: 'That project id is not valid.' }, 400);
  try {
    const { data, error } = await auth.supabase.from(TABLE).select(COLUMNS).eq('id', id).maybeSingle();
    if (error) return send(auth.route, { error: 'The project could not be loaded. Try again.' }, 500);
    if (!data) return send(auth.route, { error: 'Project not found.' }, 404);
    return send(auth.route, { project: toProject(data) });
  } catch {
    return send(auth.route, { error: 'The project could not be loaded. Try again.' }, 500);
  }
}

export async function PATCH(request, { params }) {
  const blocked = await maintenanceApiBlock('/api/projects', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  const rejected = originRejected(request, auth.route);
  if (rejected) return rejected;
  const { id } = await params;
  if (!validSavedId(id)) return send(auth.route, { error: 'That project id is not valid.' }, 400);
  const read = await readSavedBody(request, MAX_PROJECT_BYTES * 2);
  if (read.error) return send(auth.route, { error: read.error }, read.status);
  const checked = normalizeProjectInput(read.body);
  if (!checked.ok) return send(auth.route, { error: checked.error }, checked.status);
  try {
    const { data, error } = await auth.supabase
      .from(TABLE)
      .update(checked.value)
      .eq('id', id)
      .select(COLUMNS)
      .maybeSingle();
    if (error) return send(auth.route, { error: 'The project could not be saved. Try again.' }, 500);
    if (!data) return send(auth.route, { error: 'Project not found.' }, 404);
    return send(auth.route, { project: toProject(data) });
  } catch {
    return send(auth.route, { error: 'The project could not be saved. Try again.' }, 500);
  }
}

export async function DELETE(request, { params }) {
  const blocked = await maintenanceApiBlock('/api/projects', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  const rejected = originRejected(request, auth.route);
  if (rejected) return rejected;
  const { id } = await params;
  if (!validSavedId(id)) return send(auth.route, { error: 'That project id is not valid.' }, 400);
  try {
    const { data, error } = await auth.supabase.from(TABLE).delete().eq('id', id).select('id').maybeSingle();
    if (error) return send(auth.route, { error: 'The project could not be removed. Try again.' }, 500);
    if (!data) return send(auth.route, { error: 'Project not found.' }, 404);
    return send(auth.route, { ok: true, id: data.id });
  } catch {
    return send(auth.route, { error: 'The project could not be removed. Try again.' }, 500);
  }
}
