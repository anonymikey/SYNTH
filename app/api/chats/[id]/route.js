import { maintenanceApiBlock } from '../../../../lib/maintenance.js';
import { authSaved, originRejected, readSavedBody, send, toChat } from '../../../../lib/saved-api';
import { MAX_CHAT_BYTES, normalizeChatInput, validSavedId } from '../../../../lib/saved-items';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TABLE = 'chats';
const COLUMNS = 'id, title, messages, created_at, updated_at';

export async function GET(request, { params }) {
  const blocked = await maintenanceApiBlock('/api/chats', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  if (!validSavedId(id)) return send(auth.route, { error: 'That chat id is not valid.' }, 400);
  try {
    const { data, error } = await auth.supabase.from(TABLE).select(COLUMNS).eq('id', id).maybeSingle();
    if (error) return send(auth.route, { error: 'The chat could not be loaded. Try again.' }, 500);
    if (!data) return send(auth.route, { error: 'Chat not found.' }, 404);
    return send(auth.route, { chat: toChat(data) });
  } catch {
    return send(auth.route, { error: 'The chat could not be loaded. Try again.' }, 500);
  }
}

export async function PATCH(request, { params }) {
  const blocked = await maintenanceApiBlock('/api/chats', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  const rejected = originRejected(request, auth.route);
  if (rejected) return rejected;
  const { id } = await params;
  if (!validSavedId(id)) return send(auth.route, { error: 'That chat id is not valid.' }, 400);
  const read = await readSavedBody(request, MAX_CHAT_BYTES * 2);
  if (read.error) return send(auth.route, { error: read.error }, read.status);
  const checked = normalizeChatInput(read.body);
  if (!checked.ok) return send(auth.route, { error: checked.error }, checked.status);
  try {
    const { data, error } = await auth.supabase
      .from(TABLE)
      .update(checked.value)
      .eq('id', id)
      .select(COLUMNS)
      .maybeSingle();
    if (error) return send(auth.route, { error: 'The chat could not be saved. Try again.' }, 500);
    if (!data) return send(auth.route, { error: 'Chat not found.' }, 404);
    return send(auth.route, { chat: toChat(data) });
  } catch {
    return send(auth.route, { error: 'The chat could not be saved. Try again.' }, 500);
  }
}

export async function DELETE(request, { params }) {
  const blocked = await maintenanceApiBlock('/api/chats', request ?? null);
  if (blocked) return blocked;
  const auth = await authSaved(request);
  if (auth.response) return auth.response;
  const rejected = originRejected(request, auth.route);
  if (rejected) return rejected;
  const { id } = await params;
  if (!validSavedId(id)) return send(auth.route, { error: 'That chat id is not valid.' }, 400);
  try {
    const { data, error } = await auth.supabase.from(TABLE).delete().eq('id', id).select('id').maybeSingle();
    if (error) return send(auth.route, { error: 'The chat could not be removed. Try again.' }, 500);
    if (!data) return send(auth.route, { error: 'Chat not found.' }, 404);
    return send(auth.route, { ok: true, id: data.id });
  } catch {
    return send(auth.route, { error: 'The chat could not be removed. Try again.' }, 500);
  }
}
