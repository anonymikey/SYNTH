import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const builder = readFileSync(fileURLToPath(new URL('../components/Builder.js', import.meta.url)), 'utf8');

// When a repair keeps a user edit, the note stays up and offers a new check.
test('the kept-edit note has a Re-run check button', () => {
  assert.match(builder, /const \[previewHeld, setPreviewHeld\] = useState\(\[\]\)/);
  assert.match(builder, /Kept your edit to \{previewHeld\.join\(', '\)\}/);
  assert.match(builder, /onClick=\{recheckPreview\}[^>]*>\{previewCheck \? 'Checking…' : 'Re-run check'\}/);
});

test('a repair reports the paths it held instead of a toast that fades', () => {
  assert.match(builder, /const merged = mergeRepairReply\(filesRef\.current, parsed, baseline\);\n    setPreviewHeld\(merged\.held\);/);
});

test('the re-run loads a fresh preview document, then checks it', () => {
  const start = builder.indexOf('async function recheckPreview()');
  const body = builder.slice(start, builder.indexOf('// Several files download', start));
  assert.ok(start > 0);
  assert.ok(body.indexOf('setFrame((n) => n + 1)') < body.indexOf('collectPreviewIssues(projectLanguage)'));
  assert.match(body, /setPreviewCheck\('Checking the preview…'\)/);
  assert.match(body, /finally \{\n      setPreviewCheck\(''\);/);
  assert.match(body, /repairPreview\(found, projectLanguage, checkStartedWith\)/);
});

test('a new build clears the kept-edit note', () => {
  assert.match(builder, /setPreviewIssues\(\[\]\); setPreviewCheck\(''\); setPreviewHeld\(\[\]\);/);
});
