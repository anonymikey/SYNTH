import test from 'node:test';
import assert from 'node:assert/strict';
import { PREVIEW_SOURCE, previewNonce, probeScript, withPreviewProbe, readPreviewReport, previewIssueLines } from '../lib/preview-probe.js';

test('the probe is added to the preview page once and project content is kept', () => {
  const page = '<!doctype html><html><head><title>t</title></head><body><h1>Hi</h1></body></html>';
  const out = withPreviewProbe(page, 'abc123');
  assert.match(out, /<script data-synth-probe="1">/);
  assert.ok(out.indexOf('data-synth-probe') < out.indexOf('<title>'), 'the probe runs early, before page scripts');
  assert.ok(out.includes('<h1>Hi</h1>'));
  assert.equal(withPreviewProbe(out, 'other'), out, 'a second pass keeps one probe');
  assert.equal(withPreviewProbe('', 'abc'), '');
  assert.match(probeScript('n1'), /parent\.postMessage/);
  assert.match(probeScript('n1'), /unhandledrejection/);
});

test('pages without a head still get the probe', () => {
  const out = withPreviewProbe('<body><p>x</p></body>', 'n2');
  assert.match(out, /data-synth-probe/);
  assert.ok(out.includes('<p>x</p>'));
});

test('reports are matched to one preview document', () => {
  const report = { source: PREVIEW_SOURCE, nonce: 'a1', kind: 'error', text: 'ReferenceError: x is not defined\n(line 12)' };
  assert.deepEqual(readPreviewReport(report, 'a1'), { kind: 'error', text: 'ReferenceError: x is not defined (line 12)' });
  assert.equal(readPreviewReport(report, 'b2'), null);
  assert.deepEqual(readPreviewReport({ source: PREVIEW_SOURCE, nonce: 'a1', kind: 'ready' }, 'a1'), { kind: 'ready', text: '' });
  assert.equal(readPreviewReport({ source: 'other', nonce: 'a1', kind: 'error', text: 'x' }, 'a1'), null);
  assert.equal(readPreviewReport(null, 'a1'), null);
});

test('each preview document has its own stable id', () => {
  assert.equal(previewNonce('<h1>a</h1>'), previewNonce('<h1>a</h1>'));
  assert.notEqual(previewNonce('<h1>a</h1>'), previewNonce('<h1>b</h1>'));
});

test('issue lines are short and readable', () => {
  assert.deepEqual(previewIssueLines([{ kind: 'resource', text: 'Could not load app.css' }, { kind: 'blank', text: 'The page shows no text and no controls.' }, { kind: 'error', text: '' }]), [
    'Missing file: Could not load app.css',
    'Blank page: The page shows no text and no controls.',
  ]);
});
