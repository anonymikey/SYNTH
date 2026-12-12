import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLUGIN_LIMITS,
  PLUGIN_AUTH,
  PLUGIN_SCOPES,
  PLUGIN_HOOK_EVENTS,
  PLUGIN_HOOK_ACTIONS,
  PLUGIN_COMPONENT_KEYS,
  isValidPluginName,
  isValidSemver,
  normalizeAuthor,
  normalizeUserConfigEntry,
  parsePluginManifest,
  defaultManifest,
  manifestToObject,
} from '../lib/plugin-manifest.js';

test('name validation accepts slugs and rejects bad ones', () => {
  for (const name of ['my-plugin', 'abc', 'plugin-42', 'a-b-c']) {
    assert.equal(isValidPluginName(name), true, name);
  }
  for (const name of ['', 'ab', 'My-Plugin', 'plugin_name', '-abc', 'abc-', 'a--b', '123456789012345678901234567890123456789012345678901234567890123']) {
    assert.equal(isValidPluginName(name), false, name);
  }
});

test('semver validation', () => {
  for (const v of ['1.0.0', '0.2.1', '1.0.0-rc.1', '2.0.0+build.5']) {
    assert.equal(isValidSemver(v), true, v);
  }
  for (const v of ['', '1.0', 'v1.0.0', '1.0.0.0', 'abc']) {
    assert.equal(isValidSemver(v), false, v);
  }
});

test('a minimal valid manifest parses and gets defaults', () => {
  const result = parsePluginManifest({ name: 'hello-world' });
  assert.equal(result.ok, true, result.errors.join('; '));
  const m = result.manifest;
  assert.equal(m.name, 'hello-world');
  assert.equal(m.displayName, 'hello-world');
  assert.equal(m.version, '1.0.0');
  assert.equal(m.defaultEnabled, true);
  assert.deepEqual([...m.keywords], []);
  assert.deepEqual([...m.dependencies], []);
  assert.deepEqual([...m.userConfig], []);
  for (const key of PLUGIN_COMPONENT_KEYS) assert.equal(m.components[key], null);
});

test('a full manifest keeps all fields', () => {
  const input = {
    name: 'expense-tool',
    displayName: 'Expense Tool',
    version: '2.1.0',
    description: 'Tracks expenses.',
    author: { name: 'Acme', url: 'https://acme.example.com' },
    license: 'MIT',
    keywords: ['finance', 'expenses'],
    defaultEnabled: false,
    dependencies: ['core-plugin'],
    components: { skills: 'skills/', commands: 'commands/', hooks: 'hooks.json', mcpServers: 'mcp.json' },
    userConfig: [{ key: 'API_TOKEN', label: 'API token', secret: true, required: true }],
  };
  const result = parsePluginManifest(input);
  assert.equal(result.ok, true, result.errors.join('; '));
  const m = result.manifest;
  assert.equal(m.displayName, 'Expense Tool');
  assert.equal(m.version, '2.1.0');
  assert.equal(m.author.name, 'Acme');
  assert.equal(m.defaultEnabled, false);
  assert.equal(m.components.skills, 'skills/');
  assert.equal(m.components.hooks, 'hooks.json');
  assert.equal(m.userConfig[0].key, 'API_TOKEN');
  assert.equal(m.userConfig[0].secret, true);
  assert.equal(m.userConfig[0].required, true);
});

test('missing name fails unless a folder name is supplied', () => {
  assert.equal(parsePluginManifest({}).ok, false);
  assert.equal(parsePluginManifest({}, { folderName: 'my-plugin' }).ok, true);
  assert.equal(parsePluginManifest({}, { folderName: 'my-plugin' }).manifest.name, 'my-plugin');
});

test('invalid name, version and author are reported', () => {
  const result = parsePluginManifest({ name: 'Bad Name', version: '1.x', author: { name: 'x', url: 'http://insecure.example.com' } });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /name/i.test(e)));
  assert.ok(result.errors.some((e) => /version/i.test(e)));
  assert.ok(result.errors.some((e) => /author/i.test(e)));
});

test('userConfig validates keys and rejects duplicates', () => {
  const bad = parsePluginManifest({ name: 'my-plugin', userConfig: [{ key: '1bad' }] });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /userConfig key/i.test(e)));

  const dup = parsePluginManifest({ name: 'my-plugin', userConfig: [{ key: 'TOKEN' }, { key: 'TOKEN' }] });
  assert.equal(dup.ok, false);
  assert.ok(dup.errors.some((e) => /Duplicate/i.test(e)));
});

test('author can be a string and keywords/dependencies are lists', () => {
  const result = parsePluginManifest({ name: 'my-plugin', author: 'Someone', keywords: 'a, b', dependencies: 'dep-one' });
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.manifest.author.name, 'Someone');
  assert.deepEqual([...result.manifest.keywords], ['a', 'b']);
  assert.deepEqual([...result.manifest.dependencies], ['dep-one']);
});

test('a JSON string is parsed', () => {
  const result = parsePluginManifest('{"name":"from-string","version":"3.0.0"}');
  assert.equal(result.ok, true);
  assert.equal(result.manifest.name, 'from-string');
  assert.equal(result.manifest.version, '3.0.0');
});

test('invalid JSON and non-object input fail', () => {
  assert.equal(parsePluginManifest('{not json}').ok, false);
  assert.equal(parsePluginManifest('[]').ok, false);
  assert.equal(parsePluginManifest(42).ok, false);
});

test('inline mcpServers array is accepted and validated', () => {
  const result = parsePluginManifest({
    name: 'my-plugin',
    components: { mcpServers: [{ name: 'svc', url: 'https://example.com/mcp', auth: 'oauth', scopes: ['read'], allowedTools: ['search'] }] },
  });
  assert.equal(result.ok, true, result.errors.join('; '));
  const servers = result.manifest.components.mcpServers;
  assert.equal(Array.isArray(servers), true);
  assert.equal(servers[0].name, 'svc');
  assert.equal(servers[0].auth, 'oauth');
});

test('bad mcpServers entry is reported', () => {
  const result = parsePluginManifest({ name: 'my-plugin', components: { mcpServers: [{ url: 'https://x' }] } });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /name/i.test(e)));
});

test('defaultManifest returns a manifest or null', () => {
  assert.equal(defaultManifest('my-plugin').name, 'my-plugin');
  assert.equal(defaultManifest(''), null);
});

test('manifestToObject round-trips', () => {
  const result = parsePluginManifest({ name: 'my-plugin', keywords: ['a'] });
  const obj = manifestToObject(result.manifest);
  assert.equal(obj.name, 'my-plugin');
  assert.deepEqual(obj.keywords, ['a']);
  // Frozen original is not mutated.
  assert.equal(result.manifest.keywords.includes('b'), false);
});

test('constants are frozen and complete', () => {
  assert.ok(Object.isFrozen(PLUGIN_AUTH));
  assert.ok(Object.isFrozen(PLUGIN_HOOK_EVENTS));
  assert.ok(PLUGIN_HOOK_EVENTS.includes('beforeToolCall'));
  assert.ok(PLUGIN_HOOK_ACTIONS.includes('block'));
  assert.ok(PLUGIN_SCOPES.includes('plugin'));
  assert.ok(PLUGIN_COMPONENT_KEYS.includes('mcpServers'));
  assert.ok(PLUGIN_LIMITS.manifestBytes === 64 * 1024);
});

test('normalizeUserConfigEntry works directly', () => {
  const ok = normalizeUserConfigEntry({ key: 'API_TOKEN', label: 'Token', secret: true, required: false });
  assert.equal(ok.ok, true);
  assert.equal(ok.entry.key, 'API_TOKEN');
  assert.equal(ok.entry.secret, true);
  const bad = normalizeUserConfigEntry('nope');
  assert.equal(bad.ok, false);
});
