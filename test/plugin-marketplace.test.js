import test from 'node:test';
import assert from 'node:assert/strict';
import { githubTarget, githubToken, loadMarketplace, pluginFilesFromTree, readMarketplacePlugin } from '../lib/plugin-marketplace.js';
import { PLUGIN_SOURCE } from '../lib/plugin-catalog.js';

const tree = [
  { path: 'plugins/demo/.claude-plugin/plugin.json', type: 'blob' },
  { path: 'plugins/demo/skills/one/SKILL.md', type: 'blob' },
  { path: 'plugins/demo/commands/run.md', type: 'blob' },
  { path: 'plugins/demo/README.md', type: 'blob' },
  { path: 'plugins/other/skills/two/SKILL.md', type: 'blob' },
];

const entry = {
  name: 'demo',
  displayName: 'Demo',
  description: 'A demo plugin',
  author: 'Acme',
  homepage: 'https://example.com/demo',
  tags: [],
  source: { kind: 'git-subdir', url: 'https://github.com/acme/demo.git', path: 'plugins/demo', sha: 'abc123' },
};

test('a plugin source becomes a GitHub repository, ref and folder', () => {
  assert.deepEqual(githubTarget(entry), { owner: 'acme', repo: 'demo', ref: 'abc123', path: 'plugins/demo' });
  assert.deepEqual(githubTarget({ source: { kind: 'path', path: 'external_plugins/github' } }), { owner: 'anthropics', repo: 'claude-plugins-official', ref: 'main', path: 'external_plugins/github' });
  assert.deepEqual(githubTarget({ source: { kind: 'url', url: 'https://github.com/obra/superpowers.git', ref: 'main' } }), { owner: 'obra', repo: 'superpowers', ref: 'main', path: '' });
  assert.equal(githubTarget({ source: { kind: 'command', url: 'npx something' } }), null);
});

test('only the files SYNTH can use are read, under the plugin folder', () => {
  const files = pluginFilesFromTree(tree, 'plugins/demo');
  assert.deepEqual(files.map((file) => file.rel), ['plugin.json', 'skills/one/SKILL.md', 'commands/run.md']);
  assert.equal(files[0].full, 'plugins/demo/.claude-plugin/plugin.json');
  assert.deepEqual(pluginFilesFromTree(tree, 'plugins/missing'), []);
});

test('a real plugin installs as data only, with its own skills and commands', async () => {
  const fetch = async (url) => {
    if (url.includes('/git/trees/')) return { ok: true, text: JSON.stringify({ tree }) };
    if (url.endsWith('/plugin.json')) return { ok: true, text: JSON.stringify({ name: 'demo', version: '1.0.0', description: 'A demo plugin' }), bytes: 60 };
    if (url.endsWith('/SKILL.md')) return { ok: true, text: `---\nname: one\ndescription: ${'Use this skill when the demo needs one clear answer. '.repeat(6)}\n---\n\nDo the thing.`, bytes: 60 };
    if (url.endsWith('/run.md')) return { ok: true, text: '---\ndescription: Run it\n---\n\nRun the demo.', bytes: 40 };
    return { ok: false, status: 404, text: '' };
  };
  const result = await readMarketplacePlugin({ ...entry, name: 'demo-one' }, { fetch, now: 1 });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.manifest.name, 'demo');
  assert.equal(result.components.skills.length, 1);
  assert.equal(result.components.skills[0].name, 'one');
  assert.equal(result.components.commands.length, 1);
  assert.equal(result.components.commands[0].name, 'run');
});

test('a plugin with only a connector says so instead of installing nothing', async () => {
  const fetch = async (url) => {
    if (url.includes('/git/trees/')) return { ok: true, text: JSON.stringify({ tree: [{ path: 'plugins/mcp/.mcp.json', type: 'blob' }] }) };
    // A real .mcp.json lists its servers as a bare map, with no mcpServers wrapper.
    if (url.endsWith('/.mcp.json')) return { ok: true, text: JSON.stringify({ demo: { type: 'http', url: 'https://mcp.example.com' } }), bytes: 60 };
    return { ok: false, status: 404, text: '' };
  };
  const result = await readMarketplacePlugin({ ...entry, name: 'demo-mcp', source: { ...entry.source, path: 'plugins/mcp' } }, { fetch, now: 2 });
  assert.equal(result.ok, false);
  assert.equal(result.needsConnection, true);
  assert.match(result.error, /connector/i);
});

test('only a real-looking GitHub token is sent to GitHub', () => {
  assert.equal(githubToken('ghp_0123456789abcdefghij'), 'ghp_0123456789abcdefghij');
  assert.equal(githubToken('github_pat_11ABCDEFG0123456789_abcdefghij'), 'github_pat_11ABCDEFG0123456789_abcdefghij');
  assert.equal(githubToken('short'), '');
  assert.equal(githubToken('has space 0123456789abcdefghij'), '');
  assert.equal(githubToken(''), '');
});

test('a GitHub token is used for the file list, and a saved list survives a rate limit', async () => {
  const calls = [];
  const files = [{ path: 'plugin.json', type: 'blob' }, { path: 'skills/one/SKILL.md', type: 'blob' }];
  const fetch = async (url, options = {}) => {
    calls.push({ url, headers: options.headers || {} });
    if (url.includes('/git/trees/')) return { ok: true, status: 200, text: JSON.stringify({ tree: files }) };
    if (url.endsWith('/plugin.json')) return { ok: true, status: 200, text: JSON.stringify({ name: 'cached', version: '1.0.0', description: 'A cached plugin' }), bytes: 60 };
    if (url.endsWith('/SKILL.md')) return { ok: true, status: 200, text: '---\nname: one\ndescription: Use this skill when the demo needs one clear answer.\n---\n\nDo it.', bytes: 40 };
    return { ok: false, status: 404, text: '' };
  };
  const source = { kind: 'url', url: 'https://github.com/acme/cached.git', ref: 'main' };
  const first = await readMarketplacePlugin({ name: 'cached-one', source }, { fetch, now: Date.now(), token: 'ghp_0123456789abcdefghij' });
  assert.equal(first.ok, true, first.error);
  const treeCall = calls.find((call) => call.url.includes('/git/trees/'));
  assert.equal(treeCall.headers.authorization, 'Bearer ghp_0123456789abcdefghij');

  // GitHub now refuses the file list. The saved list still installs the plugin.
  const blocked = async (url, options = {}) => {
    if (url.includes('/git/trees/')) return { ok: false, status: 403, text: '' };
    return fetch(url, options);
  };
  const second = await readMarketplacePlugin({ name: 'cached-two', source }, { fetch: blocked, now: Date.now() });
  assert.equal(second.ok, true, second.error);
  assert.equal(second.components.skills.length, 1);
});

test('the saved file list is kept in shared storage, so a restart does not need GitHub', async () => {
  const files = [{ path: 'plugin.json', type: 'blob' }, { path: 'skills/one/SKILL.md', type: 'blob' }];
  const fetch = async (url) => {
    if (url.includes('/git/trees/')) return { ok: true, status: 200, text: JSON.stringify({ tree: files }) };
    if (url.endsWith('/plugin.json')) return { ok: true, status: 200, text: JSON.stringify({ name: 'stored', version: '1.0.0', description: 'A stored plugin' }), bytes: 60 };
    return { ok: true, status: 200, text: '---\nname: one\ndescription: Use this skill when the demo needs one clear answer.\n---\n\nDo it.', bytes: 40 };
  };
  const source = { kind: 'url', url: 'https://github.com/acme/stored.git', ref: 'main' };
  const start = Date.now();
  const first = await readMarketplacePlugin({ name: 'stored-one', source }, { fetch, now: start });
  assert.equal(first.ok, true, first.error);

  // A new module instance has an empty memory cache, like a restarted server. The stored list is
  // used after the memory window, even when GitHub refuses the request.
  const restarted = await import('../lib/plugin-marketplace.js?restart=1');
  const blocked = async (url) => url.includes('/git/trees/') ? { ok: false, status: 403, text: '' } : fetch(url);
  const later = await restarted.readMarketplacePlugin({ name: 'stored-two', source }, { fetch: blocked, now: start + 7 * 60 * 60 * 1000 });
  assert.equal(later.ok, true, later.error);
  assert.equal(later.components.skills.length, 1);
});

test('the directory falls back to the saved copy when the site cannot be read', async () => {
  const fail = async () => { throw new Error('offline'); };
  const result = await loadMarketplace({ force: true, fetch: fail, now: Date.now() });
  assert.equal(result.ok, true);
  assert.equal(result.live, false);
  assert.ok(result.entries.length > 100, 'the saved copy must hold the real directory');
  assert.match(result.error, /saved copy/i);
  assert.ok(result.entries.some((item) => item.name === 'github'));
  assert.match(PLUGIN_SOURCE.url, /marketplace\.json$/);
});
