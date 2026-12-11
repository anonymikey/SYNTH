// Next 15 reads cookies asynchronously. Every owner check must await isAdmin(), or it always sees
// a promise and the check is wrong. This test fails when a call in app/ or lib/ lacks await.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname;

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.jsx') || entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

test('every call to isAdmin uses await', async () => {
  const files = [...await walk(path.join(root, 'app')), ...await walk(path.join(root, 'lib'))];
  const bad = [];
  let calls = 0;
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    const pattern = /isAdmin\s*\(/g;
    for (const match of source.matchAll(pattern)) {
      const before = source.slice(0, match.index);
      // The definition and the import are not calls.
      if (/(?:async\s+function|function)\s+$/.test(before)) continue;
      if (/import\s*\{[^}]*$/.test(before)) continue;
      calls += 1;
      if (!/await\s+$/.test(before)) {
        const line = before.split('\n').length;
        bad.push(`${path.relative(root, file)}:${line}`);
      }
    }
  }
  assert.ok(calls > 0, 'the scan must find the owner checks');
  assert.deepEqual(bad, [], `isAdmin() without await: ${bad.join(', ')}`);
});
