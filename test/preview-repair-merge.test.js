import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFiles, mergeRepairReply } from '../lib/files.js';

// A mocked model reply: one short sentence, then one fenced file block.
const modelReply = (path, body) => `I fixed the preview problem.\n\n\`\`\`js file=${path}\n${body}\n\`\`\`\n`;

const baseline = { 'index.html': '<h1>old</h1>', 'app.js': 'start();' };

test('a repair reply keeps an edit made in the Code pane during the check', () => {
  // The check starts, then the user edits app.js in the Code pane.
  const current = { ...baseline, 'app.js': 'start();\n// my edit' };
  const parsed = parseFiles(modelReply('index.html', '<h1>fixed</h1>'));
  const merged = mergeRepairReply(current, parsed, baseline);
  assert.equal(merged.files['index.html'], '<h1>fixed</h1>', 'the reported problem is repaired');
  assert.match(merged.files['app.js'], /my edit/, 'the edit is still there');
  assert.deepEqual(merged.changed, [{ path: 'index.html', kind: 'edit' }]);
  assert.deepEqual(merged.held, []);
});

test('a repair reply does not replace a file edited after the check started', () => {
  const current = { ...baseline, 'app.js': 'start();\n// my edit' };
  const parsed = parseFiles(modelReply('app.js', 'start();\n// model fix'));
  const merged = mergeRepairReply(current, parsed, baseline);
  assert.equal(merged.files['app.js'], 'start();\n// my edit', 'the user edit is kept');
  assert.deepEqual(merged.changed, []);
  assert.deepEqual(merged.held, ['app.js'], 'the reply is reported, not applied in silence');
  assert.deepEqual(merged.parsed.files, [], 'the reply no longer claims that file');
});

test('a held delete is reported and the file stays', () => {
  const current = { ...baseline, 'app.js': 'start();\n// my edit' };
  const parsed = parseFiles('Removing it.\n\n```delete\napp.js\n```\n');
  const merged = mergeRepairReply(current, parsed, baseline);
  assert.equal(merged.files['app.js'], 'start();\n// my edit');
  assert.deepEqual(merged.held, ['app.js']);
  assert.deepEqual(merged.parsed.deletes, []);
});

test('a repair reply still applies to files the user did not touch', () => {
  const current = { ...baseline };
  const parsed = parseFiles(modelReply('app.js', 'start();\n// model fix'));
  const merged = mergeRepairReply(current, parsed, baseline);
  assert.equal(merged.files['app.js'], 'start();\n// model fix');
  assert.deepEqual(merged.changed, [{ path: 'app.js', kind: 'edit' }]);
  assert.deepEqual(merged.held, []);
});

test('a repair reply can add a new file', () => {
  const parsed = parseFiles(modelReply('fix.js', 'console.log(1);'));
  const merged = mergeRepairReply(baseline, parsed, baseline);
  assert.equal(merged.files['fix.js'], 'console.log(1);');
  assert.deepEqual(merged.changed, [{ path: 'fix.js', kind: 'new' }]);
});
