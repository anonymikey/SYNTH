import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const builder = readFileSync(fileURLToPath(new URL('../components/Builder.js', import.meta.url)), 'utf8');

// Every project write goes through the setFiles wrapper, so the ref and the state copy stay equal.
test('the project state is written only by the setFiles wrapper', () => {
  const writers = builder.match(/setFileState/g) || [];
  assert.equal(writers.length, 2, 'one useState binding and one call inside setFiles');
  assert.match(builder, /const \[files, setFileState\] = useState\(\{\}\)/);
  assert.match(builder, /function setFiles\(next\) \{\n    const value = typeof next === 'function' \? next\(filesRef\.current\) : next;\n    filesRef\.current = value;\n    setFileState\(value\);\n  \}/);
});

test('the files ref is updated in one place only', () => {
  const refWrites = builder.match(/filesRef\.current =/g) || [];
  assert.equal(refWrites.length, 1, 'only setFiles moves the ref');
  assert.match(builder, /filesRef\.current = value;/);
});
