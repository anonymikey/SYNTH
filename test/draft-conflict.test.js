import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { draftSave, diffLines } from '../lib/files.js';

const explorer = readFileSync(fileURLToPath(new URL('../components/FileExplorer.js', import.meta.url)), 'utf8');

// The editor saves a draft only when the file is still the text the draft started from.
test('a draft over an unchanged file saves', () => {
  assert.equal(draftSave('let a = 1;', 'let a = 1;', 'let a = 2;'), 'clean');
});

test('a draft over a file that changed while it was open is stale', () => {
  // A build writes app.js after the draft started.
  const base = 'let a = 1;';
  const fromBuild = 'let a = 3; // from the build';
  assert.equal(draftSave(base, fromBuild, 'let a = 2; // mine'), 'stale');
});

test('a stale draft does not overwrite the new file', () => {
  const files = { 'app.js': 'let a = 1;' };
  const base = files['app.js'];
  const draft = 'let a = 2; // mine';
  files['app.js'] = 'let a = 3; // from the build'; // the build lands while the draft is open
  // This is the branch in FileExplorer: a stale draft asks first, so nothing is written here.
  if (draftSave(base, files['app.js'], draft) === 'clean') files['app.js'] = draft;
  assert.equal(files['app.js'], 'let a = 3; // from the build');
});

test('a draft whose text is already in the file saves without a question', () => {
  assert.equal(draftSave('old', 'same text', 'same text'), 'clean');
});

test('a draft for a file deleted meanwhile is stale', () => {
  assert.equal(draftSave('old text', '', 'new text'), 'stale');
});

test('the differences show the new version and the draft apart', () => {
  const rows = diffLines('a\nb from build\nc', 'a\nb mine\nc');
  assert.deepEqual(rows, [
    { kind: 'same', text: 'a' },
    { kind: 'gone', text: 'b from build' },
    { kind: 'added', text: 'b mine' },
    { kind: 'same', text: 'c' },
  ]);
});

test('the differences keep unchanged lines as they are', () => {
  const rows = diffLines('one\ntwo', 'one\ntwo');
  assert.deepEqual(rows, [{ kind: 'same', text: 'one' }, { kind: 'same', text: 'two' }]);
  assert.equal(rows.every((row) => row.kind === 'same'), true);
});

test('the editor asks before a stale draft is saved, and offers the three choices', () => {
  assert.match(explorer, /const save = \(\) => \{\n    if \(busy\) return;\n    const current = files\[viewPath\] \?\? '';\n    if \(draftSave\(baseRef\.current, current, draft\) === 'stale'\) \{ setConflict\(\{ current \}\); return; \}/);
  assert.match(explorer, /const baseRef = useRef\(''\)/);
  assert.match(explorer, /baseRef\.current = content;/);
  assert.match(explorer, /This file changed while you were editing/);
  assert.match(explorer, />Keep mine</);
  assert.match(explorer, />Use new version</);
  assert.match(explorer, /'View differences'/);
  assert.match(explorer, /diffLines\(conflict\.current, draft\)/);
});

test('Keep mine saves the draft and Use new version keeps the file', () => {
  assert.match(explorer, /const keepMine = \(\) => \{ onSave\(viewPath, draft\); stopEdit\(\); \}/);
  assert.match(explorer, /const useNew = \(\) => \{ setDraft\(conflict\?\.current \?\? ''\); stopEdit\(\); \}/);
});
