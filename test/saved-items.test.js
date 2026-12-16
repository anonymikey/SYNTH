import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  chatTitle, cleanSavedTitle, normalizeChatInput, normalizeProjectInput, projectTitle,
  serializeChatMessages, serializeProject, serializeProjectHistory, validSavedId,
} from '../lib/saved-items.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const ID = '3f1c2a4b-5d6e-4f70-8a91-b2c3d4e5f607';

test('saved ids and titles are checked and bounded', () => {
  assert.equal(validSavedId(ID), true);
  assert.equal(validSavedId('not-a-uuid'), false);
  assert.equal(validSavedId('../../profiles'), false);
  assert.equal(validSavedId(null), false);
  assert.equal(cleanSavedTitle('  Hello   world  ', 'Fallback'), 'Hello world');
  assert.equal(cleanSavedTitle('   ', 'Fallback'), 'Fallback');
  assert.equal(cleanSavedTitle('x'.repeat(500), 'Fallback').length, 120);
});

test('chat messages keep text and feedback but not image pixels', () => {
  const messages = serializeChatMessages([
    { role: 'user', content: 'Make a logo', images: ['data:image/png;base64,AAAA'], clientId: 'local' },
    { role: 'assistant', content: 'Here it is', generatedImage: 'data:image/png;base64,BBBB', imagePrompt: 'A logo', id: 'evt-1', fb: 1, feedback: { category: 'good', comment: 'Nice' }, complete: true },
    { role: 'system', content: 'ignore me' },
  ]);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].images, undefined);
  assert.equal(messages[0].clientId, undefined);
  assert.equal(messages[1].generatedImage, undefined);
  assert.equal(messages[1].imagePrompt, 'A logo');
  assert.deepEqual(messages[1].feedback, { category: 'good', comment: 'Nice' });
  assert.equal(chatTitle(messages), 'Make a logo');
  assert.equal(chatTitle([]), 'New chat');
});

test('chat input needs messages and stays under the size limit', () => {
  const ok = normalizeChatInput({ title: '', messages: [{ role: 'user', content: 'Hello there' }] });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.title, 'Hello there');
  assert.equal(normalizeChatInput({ messages: [] }).ok, false);
  assert.equal(normalizeChatInput(null).ok, false);
  const big = normalizeChatInput({ messages: Array.from({ length: 20 }, () => ({ role: 'user', content: 'x'.repeat(100000) })) });
  assert.equal(big.ok, false);
  assert.equal(big.status, 413);
});

test('projects keep sorted files, folders and completed history', () => {
  const project = serializeProject({
    language: 'web',
    files: { 'z.js': 'z', 'index.html': '<html></html>', bad: 42 },
    dirs: ['css', 'css', '', 7],
    history: [
      { text: 'Build a page', status: 'done', reply: 'Done', changed: [{ path: 'index.html', kind: 'new' }], clientId: 'c1', tools: [{ big: true }], fb: 1 },
      { text: 'Still running', status: 'building' },
    ],
  });
  assert.deepEqual(Object.keys(project.files), ['index.html', 'z.js']);
  assert.equal(project.files.bad, undefined);
  assert.deepEqual(project.dirs, ['css']);
  assert.equal(project.history.length, 1);
  assert.equal(project.history[0].tools, undefined);
  assert.equal(project.title, 'Build a page');
  assert.equal(projectTitle(project.history), 'Build a page');
  assert.equal(serializeProjectHistory([{ text: 'x' }])[0].status, 'done');
  const ok = normalizeProjectInput({ files: { 'index.html': '<p>Hi</p>' }, history: [] });
  assert.equal(ok.ok, true);
  assert.equal(normalizeProjectInput({ files: {}, history: [] }).ok, false);
  assert.equal(normalizeProjectInput({ files: { 'index.html': 'x'.repeat(2100000) }, history: [] }).ok, false);
});

test('saved schema enables RLS with one owner for chats and projects', () => {
  const sql = read('../supabase/migrations/0002_chats_projects.sql');
  for (const table of ['chats', 'projects']) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${table}`));
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(sql, new RegExp(`alter table public\\.${table} force row level security`));
    assert.match(sql, new RegExp(`policy "${table}_select_own"[\\s\\S]*?using \\(auth\\.uid\\(\\) = user_id\\)`));
    assert.match(sql, new RegExp(`policy "${table}_insert_own"[\\s\\S]*?with check \\(auth\\.uid\\(\\) = user_id\\)`));
    assert.match(sql, new RegExp(`policy "${table}_update_own"[\\s\\S]*?using \\(auth\\.uid\\(\\) = user_id\\)[\\s\\S]*?with check \\(auth\\.uid\\(\\) = user_id\\)`));
    assert.match(sql, new RegExp(`policy "${table}_delete_own"[\\s\\S]*?using \\(auth\\.uid\\(\\) = user_id\\)`));
    assert.match(sql, new RegExp(`${table}_set_updated_at`));
  }
});

test('saved item routes exist and the workspace gate protects them', () => {
  for (const path of [
    '../app/api/chats/route.js',
    '../app/api/chats/[id]/route.js',
    '../app/api/projects/route.js',
    '../app/api/projects/[id]/route.js',
    '../lib/saved-api.js',
    '../lib/saved-client.js',
    '../lib/use-autosave.js',
  ]) assert.ok(read(path).length > 0, path);
  const middleware = read('../middleware.js');
  for (const prefix of ['/api/chats', '/api/projects']) {
    assert.ok(middleware.includes(`'${prefix}'`), prefix);
    assert.ok(middleware.includes(`'${prefix}/:path*'`), prefix);
  }
  for (const route of ['../app/api/chats/route.js', '../app/api/projects/route.js']) {
    const source = read(route);
    assert.match(source, /authSaved\(request\)/);
    assert.match(source, /\.insert\(\{ user_id: auth\.user\.id/);
    assert.doesNotMatch(source, /service_role/i);
  }
  for (const route of ['../app/api/chats/[id]/route.js', '../app/api/projects/[id]/route.js']) {
    const source = read(route);
    assert.match(source, /authSaved\(request\)/);
    assert.match(source, /\.eq\('id', id\)/);
    assert.match(source, /validSavedId\(id\)/);
    assert.doesNotMatch(source, /service_role/i);
  }
});

test('workspace components load, save and list account items', () => {
  const chat = read('../components/Chat.js');
  const builder = read('../components/Builder.js');
  const sidebar = read('../components/WorkspaceSidebar.js');
  const workspace = read('../app/app/WorkspaceClient.js');
  assert.match(chat, /useAutosave\(/);
  assert.match(chat, /opened\?\.chat/);
  assert.match(chat, /createSaved\('chats'/);
  assert.match(chat, /updateSaved\('chats'/);
  assert.match(chat, /autosave\.adopt\('', ''\)/);
  assert.match(builder, /useAutosave\(/);
  assert.match(builder, /opened\?\.project/);
  assert.match(builder, /createSaved\('projects'/);
  assert.match(builder, /updateSaved\('projects'/);
  assert.match(builder, /projectAutosave\.adopt\('', ''\)/);
  assert.match(sidebar, /Saved chats/);
  assert.match(sidebar, /Saved projects/);
  assert.match(sidebar, /onOpenChat/);
  assert.match(sidebar, /onDeleteProject/);
  assert.match(workspace, /listSaved\('chats'\)/);
  assert.match(workspace, /listSaved\('projects'\)/);
  assert.match(workspace, /loadSaved\('chats'/);
  assert.match(workspace, /opened=\{openedChat\}/);
  assert.match(workspace, /opened=\{openedProject\}/);
});
