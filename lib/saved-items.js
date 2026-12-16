// Shared rules for saved chats and projects. The browser and the API use the same
// clean-up and size limits, so a saved item always fits in one account row.

export const SAVED_TITLE_MAX = 120;
export const MAX_CHAT_MESSAGES = 400;
export const MAX_CHAT_BYTES = 1500000;
export const MAX_PROJECT_FILES = 400;
export const MAX_PROJECT_FILE_BYTES = 2000000;
export const MAX_PROJECT_HISTORY = 200;
export const MAX_PROJECT_BYTES = 2500000;

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clip = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

export function validSavedId(value) {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

export function cleanSavedTitle(value, fallback = '') {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, SAVED_TITLE_MAX) || fallback;
}

export function chatTitle(messages) {
  const list = Array.isArray(messages) ? messages : [];
  const first = list.find((message) => message?.role === 'user' && typeof message.content === 'string' && message.content.trim());
  return cleanSavedTitle(first?.content, 'New chat').slice(0, 80);
}

export function projectTitle(history) {
  const list = Array.isArray(history) ? history : [];
  const first = list.find((entry) => typeof entry?.text === 'string' && entry.text.trim());
  return cleanSavedTitle(first?.text, 'New project').slice(0, 72);
}

function cleanFeedback(feedback) {
  if (!feedback || typeof feedback !== 'object') return undefined;
  return { category: clip(feedback.category, 80), comment: clip(feedback.comment, 1000) };
}

// Stored messages keep the text and the feedback marks. Uploaded and generated image pixels
// are not stored, so one chat stays small.
export function serializeChatMessages(messages) {
  if (!Array.isArray(messages)) return [];
  const out = [];
  for (const message of messages) {
    if (!message || (message.role !== 'user' && message.role !== 'assistant')) continue;
    const row = { role: message.role, content: clip(message.content, 100000) };
    if (message.id) row.id = clip(String(message.id), 200);
    if (typeof message.fb === 'number') row.fb = message.fb;
    const feedback = cleanFeedback(message.feedback);
    if (feedback) row.feedback = feedback;
    if (message.regeneratedFrom) row.regeneratedFrom = clip(String(message.regeneratedFrom), 200);
    if (message.imagePrompt) row.imagePrompt = clip(message.imagePrompt, 4000);
    if (message.imageAction) row.imageAction = clip(message.imageAction, 20);
    out.push(row);
    if (out.length >= MAX_CHAT_MESSAGES) break;
  }
  return out;
}

export function serializeProjectHistory(history) {
  if (!Array.isArray(history)) return [];
  const out = [];
  for (const entry of history) {
    if (!entry || entry.status === 'building') continue;
    const row = { text: clip(entry.text, 4000), status: clip(entry.status, 20) || 'done' };
    if (entry.clientId) row.clientId = clip(String(entry.clientId), 80);
    if (entry.reply) row.reply = clip(entry.reply, 100000);
    if (Array.isArray(entry.changed)) {
      row.changed = entry.changed.slice(0, 200).filter((change) => change && change.path).map((change) => ({
        path: clip(change.path, 300),
        kind: change.kind === 'edit' || change.kind === 'del' ? change.kind : 'new',
      }));
    }
    if (entry.id) row.id = clip(String(entry.id), 200);
    if (entry.n) row.n = Math.max(0, Math.min(10, Number(entry.n) || 0));
    if (typeof entry.fb === 'number') row.fb = entry.fb;
    const feedback = cleanFeedback(entry.feedback);
    if (feedback) row.feedback = feedback;
    if (entry.stackLine) row.stackLine = clip(entry.stackLine, 300);
    if (entry.skillLine) row.skillLine = clip(entry.skillLine, 300);
    if (entry.responseOnly) row.responseOnly = true;
    if (entry.imported) row.imported = true;
    if (entry.regeneratedFrom) row.regeneratedFrom = clip(String(entry.regeneratedFrom), 200);
    if (entry.previewFix && Number(entry.previewFix.found) > 0) row.previewFix = { found: Number(entry.previewFix.found) };
    if (entry.designFix?.reason) row.designFix = { reason: clip(entry.designFix.reason, 300) };
    out.push(row);
    if (out.length >= MAX_PROJECT_HISTORY) break;
  }
  return out;
}

export function serializeProject({ files, dirs, history, language, title } = {}) {
  const cleanFiles = {};
  let total = 0;
  if (files && typeof files === 'object' && !Array.isArray(files)) {
    for (const key of Object.keys(files).sort().slice(0, MAX_PROJECT_FILES)) {
      const path = clip(key, 300);
      if (typeof files[key] !== 'string') continue;
      const content = files[key];
      if (!path || total + content.length > MAX_PROJECT_FILE_BYTES) continue;
      cleanFiles[path] = content;
      total += content.length;
    }
  }
  const seen = new Set();
  const cleanDirs = [];
  if (Array.isArray(dirs)) {
    for (const dir of dirs) {
      const path = clip(dir, 300);
      if (!path || seen.has(path)) continue;
      seen.add(path);
      cleanDirs.push(path);
      if (cleanDirs.length >= 200) break;
    }
  }
  return {
    title: cleanSavedTitle(title, projectTitle(history)),
    language: clip(language, 32) || 'auto',
    files: cleanFiles,
    dirs: cleanDirs,
    history: serializeProjectHistory(history),
  };
}

export function normalizeChatInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, status: 400, error: 'The chat data is not valid.' };
  }
  const messages = serializeChatMessages(body.messages);
  if (!messages.length) return { ok: false, status: 400, error: 'A chat needs at least one message.' };
  const title = cleanSavedTitle(body.title, chatTitle(messages));
  const value = { title, messages };
  if (JSON.stringify(value).length > MAX_CHAT_BYTES) {
    return { ok: false, status: 413, error: 'This chat is too large to save. Start a new chat.' };
  }
  return { ok: true, value };
}

export function normalizeProjectInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, status: 400, error: 'The project data is not valid.' };
  }
  const value = serializeProject(body);
  if (!Object.keys(value.files).length && !value.history.length) {
    return { ok: false, status: 400, error: 'A project needs files or history to save.' };
  }
  if (JSON.stringify(value).length > MAX_PROJECT_BYTES) {
    return { ok: false, status: 413, error: 'This project is too large to save.' };
  }
  return { ok: true, value };
}
