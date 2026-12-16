// Browser helpers for the signed-in user's saved chats and projects.
const KINDS = { chats: 'chat', projects: 'project' };
const LABELS = { chats: 'Chat', projects: 'Project' };

function singular(kind) {
  const name = KINDS[kind];
  if (!name) throw new Error('Unknown saved item.');
  return name;
}

async function request(url, options = {}) {
  const response = await fetch(url, { cache: 'no-store', ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'The account service could not be reached.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function listSaved(kind) {
  const name = singular(kind);
  const data = await request('/api/' + kind);
  return Array.isArray(data[kind]) ? data[kind] : [];
}

export async function loadSaved(kind, id) {
  const name = singular(kind);
  const data = await request('/api/' + kind + '/' + encodeURIComponent(id));
  return data[name] || null;
}

export async function createSaved(kind, payload) {
  const name = singular(kind);
  const data = await request('/api/' + kind, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return data[name] || null;
}

export async function updateSaved(kind, id, payload) {
  const name = singular(kind);
  const data = await request('/api/' + kind + '/' + encodeURIComponent(id), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return data[name] || null;
}

export async function deleteSaved(kind, id) {
  singular(kind);
  return request('/api/' + kind + '/' + encodeURIComponent(id), { method: 'DELETE' });
}

export const savedLabels = LABELS;
