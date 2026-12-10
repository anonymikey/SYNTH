import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFiles, mergeFiles, bundle, validateProjectUpdate, projectDocumentProblem } from '../lib/files.js';

const builder = readFileSync(new URL('../components/Builder.js', import.meta.url), 'utf8');

// A project that already previews well: one page and its script.
const firstBuild = [
  'Built the habit tracker.',
  '```html file=index.html',
  '<!doctype html>',
  '<html lang="en"><head><meta charset="utf-8"><title>Habits</title></head>',
  '<body><h1>Habits</h1><ul id="list"></ul><script src="script.js"></script></body></html>',
  '```',
  '```js file=script.js',
  'const habits = ["Read"];',
  'document.getElementById("list").textContent = habits.join();',
  '```',
].join('\n');

const project = mergeFiles({}, parseFiles(firstBuild)).files;
const goodPreview = bundle(project);

// The follow-up path of build(): parse, merge, validate, and write only a safe result.
function followUp(reply, request = 'Change the heading') {
  const parsed = parseFiles(reply);
  const merged = mergeFiles(project, parsed);
  const check = validateProjectUpdate({ previous: project, files: merged.files, parsed, language: 'web', request });
  return { parsed, merged, check, files: check.ok ? merged.files : project };
}

test('the first build makes a complete preview document', () => {
  assert.match(goodPreview, /<html/i);
  assert.match(goodPreview, /<body/i);
  assert.match(goodPreview, /const habits/);
});

test('a partial reply that sends a fragment is rejected and the good preview stays', () => {
  const { check, files } = followUp('Here is the new hero.\n```html\n<section class="hero"><h1>Habits</h1></section>\n```');
  assert.equal(check.ok, false);
  assert.equal(check.code, 'fragment-entry');
  assert.match(check.reason, /part of a page/);
  assert.equal(files, project, 'the rejected reply is not written');
  assert.equal(bundle(files), goodPreview, 'the preview document does not change');
});

test('an empty reply block is rejected instead of blanking the page', () => {
  const { check, files } = followUp('Updated the page.\n```html file=index.html\n\n```');
  assert.equal(check.ok, false);
  assert.equal(check.code, 'empty-entry');
  assert.match(check.reason, /empty/);
  assert.equal(bundle(files), goodPreview);
});

test('a renamed file that the page still needs is rejected', () => {
  const reply = [
    'Moved the logic into app.js.',
    '```js file=app.js',
    'const habits = ["Read"];',
    '```',
    '```delete',
    'script.js',
    '```',
  ].join('\n');
  const { check, files } = followUp(reply, 'Rename script.js to app.js');
  assert.equal(check.ok, false);
  assert.equal(check.code, 'missing-reference');
  assert.match(check.reason, /script\.js/);
  assert.equal(bundle(files), goodPreview);
});

test('an unfinished reply is never applied', () => {
  const reply = 'Changing the layout.\n```html file=index.html\n<!doctype html><html lang="en"><head><title>Habits</title>';
  const { check, files } = followUp(reply);
  assert.equal(check.ok, false);
  assert.equal(check.code, 'unfinished-file');
  assert.match(check.reason, /stopped before it finished index\.html/);
  assert.equal(bundle(files), goodPreview);
});

test('a file the request does not mention is not removed', () => {
  const reply = ['Tidied the project.', '```delete', 'notes.md', '```'].join('\n');
  const withNotes = { ...project, 'notes.md': 'Ideas' };
  const parsed = parseFiles(reply);
  const merged = mergeFiles(withNotes, parsed);
  const check = validateProjectUpdate({ previous: withNotes, files: merged.files, parsed, language: 'web', request: 'Change the heading' });
  assert.equal(check.ok, false);
  assert.equal(check.code, 'unrequested-delete');
  assert.match(check.reason, /removed notes\.md/);
});

test('a removal the user asks for is allowed', () => {
  const withNotes = { ...project, 'notes.md': 'Ideas' };
  const parsed = parseFiles(['Removed the notes.', '```delete', 'notes.md', '```'].join('\n'));
  const merged = mergeFiles(withNotes, parsed);
  const check = validateProjectUpdate({ previous: withNotes, files: merged.files, parsed, language: 'web', request: 'Delete notes.md, it is not needed' });
  assert.equal(check.ok, true);
  assert.equal(Object.hasOwn(merged.files, 'notes.md'), false);
});

test('a complete follow-up still applies and the preview updates', () => {
  const reply = [
    'Changed the heading.',
    '```html file=index.html',
    '<!doctype html>',
    '<html lang="en"><head><meta charset="utf-8"><title>Habits</title></head>',
    '<body><h1>My habits</h1><ul id="list"></ul><script src="script.js"></script></body></html>',
    '```',
  ].join('\n');
  const { check, files } = followUp(reply);
  assert.equal(check.ok, true);
  assert.match(bundle(files), /<h1>My habits<\/h1>/);
  assert.match(bundle(files), /const habits/, 'the untouched script is still there');
});

test('the preview document check reports a missing page and a missing script', () => {
  assert.equal(projectDocumentProblem({ 'notes.md': '# Notes' }).code, 'no-entry');
  assert.equal(projectDocumentProblem({ 'index.html': '<!doctype html><html><body></body></html>' }).ok, true);
  assert.equal(projectDocumentProblem({ 'index.html': '<!doctype html><html><body><script src="gone.js"></script></body></html>' }).code, 'missing-reference');
  assert.equal(projectDocumentProblem({ 'index.html': '<!doctype html><html><body><script src="script.js"></script></body></html>' }, 'typescript').ok, true);
  assert.equal(projectDocumentProblem({ 'index.html': '<!doctype html><html><body><img src="data:image/png;base64,AA"></body></html>' }).ok, true);
});

test('build() validates a follow-up before it writes the project', () => {
  assert.match(builder, /function updateIssue\(previous, parsed, files, language, request\) \{/);
  assert.match(builder, /const check = validateProjectUpdate\(\{ previous, files, parsed, language, request \}\);/);
  assert.match(builder, /const slipped = \(parsed, files, language, previous = \{\}, request = ''\) =>/);
  assert.match(builder, /slipped\(parsed, merged\.files, projectLanguage, files, text\)/);
  const start = builder.indexOf('async function build(');
  const body = builder.slice(start, builder.indexOf('function cancelCriticalRequest', start));
  assert.ok(body.indexOf('slipped(') < body.indexOf('setFiles(merged.files)'), 'the check runs before the project is written');
});

test('a rejected follow-up keeps the preview and offers Retry and Restore previous version', () => {
  assert.match(builder, /const \[previewProblem, setPreviewProblem\] = useState\(null\)/);
  assert.match(builder, /if \(!aborted && hasFiles\) setPreviewProblem\(\{ message: safeFrontendText\(e\.message\.slice\(0, 300\)\), request: text, previous: filesRef\.current \}\);/);
  assert.match(builder, /Kept your last good preview\./);
  assert.match(builder, /onClick=\{retryPreviewProblem\}>Retry</);
  assert.match(builder, /onClick=\{restorePreviewVersion\}>Restore previous version</);
  assert.match(builder, /function restorePreviewVersion\(\) \{[\s\S]*?setFiles\(problem\.previous\)/);
  assert.match(builder, /setPreviewIssues\(\[\]\); setPreviewCheck\(''\); setPreviewHeld\(\[\]\); setPreviewProblem\(null\);/);
});

test('a preview repair is validated too and can never blank the preview', () => {
  assert.match(builder, /if \(!merged\.changed\.length \|\| !validateProjectUpdate\(\{ previous: filesRef\.current, files: merged\.files, parsed: merged\.parsed, language: projectLanguage \}\)\.ok\) return null;/);
});
