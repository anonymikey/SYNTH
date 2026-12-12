import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pluginKey,
  pluginComponentsKey,
  pluginConfigKey,
  listPlugins,
  getPlugin,
  installPlugin,
  uninstallPlugin,
  enablePlugin,
  disablePlugin,
  getPluginComponents,
  getPluginConfig,
} from '../lib/plugin-store.js';
import { parsePluginManifest } from '../lib/plugin-manifest.js';

const KEY = 'd'.repeat(64);
process.env.SYNTH_TOKEN_KEY = KEY;

const manifestInput = {
  name: 'expense-tool',
  displayName: 'Expense Tool',
  version: '1.0.0',
  description: 'Tracks expenses.',
  author: { name: 'Acme', url: 'https://acme.example.com' },
  license: 'MIT',
  keywords: ['finance'],
  components: { skills: 'skills/', commands: 'commands/' },
  userConfig: [{ key: 'API_TOKEN', label: 'API token', secret: true, required: true }],
};

let counter = 0;
const owner = () => `owner_${Date.now()}_${counter++}`;

test('a plugin is installed, listed and reported', async () => {
  const me = owner();
  const installed = await installPlugin({ manifest: manifestInput, components: { skills: ['s1'] }, config: { API_TOKEN: 'secret' } }, { scope: 'personal', owner: me });
  assert.equal(installed.ok, true);
  assert.equal(installed.plugin.name, 'expense-tool');
  assert.equal(installed.plugin.enabled, true);
  assert.equal(installed.plugin.revision, 1);
  assert.ok(installed.plugin.installedAt > 0);

  const listed = await listPlugins('personal', me);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].name, 'expense-tool');

  const fetched = await getPlugin('expense-tool', { scope: 'personal', owner: me });
  assert.equal(fetched.name, 'expense-tool');

  const comps = await getPluginComponents('expense-tool');
  assert.deepEqual(comps, { skills: ['s1'] });
  const cfg = await getPluginConfig('expense-tool');
  assert.deepEqual(cfg, { API_TOKEN: 'secret' });
});

test('installing a raw manifest works', async () => {
  const me = owner();
  const installed = await installPlugin(manifestInput, { scope: 'personal', owner: me });
  assert.equal(installed.ok, true);
  assert.equal(installed.plugin.name, 'expense-tool');
});

test('a disabled plugin stays off and can be enabled', async () => {
  const me = owner();
  const installed = await installPlugin({ manifest: manifestInput, enabled: false }, { scope: 'personal', owner: me });
  assert.equal(installed.plugin.enabled, false);
  const on = await enablePlugin('expense-tool', { scope: 'personal', owner: me });
  assert.equal(on.ok, true);
  assert.equal(on.plugin.enabled, true);
  const off = await disablePlugin('expense-tool', { scope: 'personal', owner: me });
  assert.equal(off.ok, true);
  assert.equal(off.plugin.enabled, false);
});

test('uninstall removes the plugin and its data', async () => {
  const me = owner();
  await installPlugin({ manifest: manifestInput }, { scope: 'personal', owner: me });
  const removed = await uninstallPlugin('expense-tool', { scope: 'personal', owner: me });
  assert.deepEqual(removed, { ok: true, uninstalled: 'expense-tool' });
  assert.deepEqual(await listPlugins('personal', me), []);
  assert.equal(await getPlugin('expense-tool', { scope: 'personal', owner: me }), null);
  assert.equal(await getPluginComponents('expense-tool'), null);
  assert.equal(await getPluginConfig('expense-tool'), null);
  assert.equal((await uninstallPlugin('expense-tool', { scope: 'personal', owner: me })).ok, false);
});

test('invalid manifest is refused and nothing is written', async () => {
  const me = owner();
  const bad = await installPlugin({ manifest: { name: 'x' } }, { scope: 'personal', owner: me });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /name/i);
  assert.deepEqual(await listPlugins('personal', me), []);
});

test('missing dependency is refused', async () => {
  const me = owner();
  const depManifest = { ...manifestInput, name: 'needs-dep', dependencies: ['missing-dep'] };
  const result = await installPlugin({ manifest: depManifest }, { scope: 'personal', owner: me });
  assert.equal(result.ok, false);
  assert.match(result.error, /Missing dependencies/);
});

test('dependency satisfied allows install', async () => {
  const me = owner();
  await installPlugin({ manifest: manifestInput }, { scope: 'personal', owner: me });
  const depManifest = { ...manifestInput, name: 'needs-dep', dependencies: ['expense-tool'] };
  const result = await installPlugin({ manifest: depManifest }, { scope: 'personal', owner: me });
  assert.equal(result.ok, true);
});

test('personal and workspace plugins are separate', async () => {
  const me = owner();
  const space = `space_${me}`;
  await installPlugin({ manifest: manifestInput }, { scope: 'personal', owner: me });
  const shared = await installPlugin({ manifest: { ...manifestInput, name: 'shared-plugin' } }, { scope: 'workspace', owner: space });
  assert.equal(shared.ok, true);
  assert.equal((await listPlugins('personal', me)).length, 1);
  assert.equal((await listPlugins('workspace', space)).length, 1);
  assert.equal((await listPlugins('workspace', me)).length, 0);
});

test('a plugin name is unique in its scope', async () => {
  const me = owner();
  const first = await installPlugin({ manifest: manifestInput }, { scope: 'personal', owner: me });
  assert.equal(first.ok, true);
  const twice = await installPlugin({ manifest: manifestInput }, { scope: 'personal', owner: me });
  assert.equal(twice.ok, false);
  assert.equal(twice.status, 409);
  assert.match(twice.error, /already installed in this scope/);
  assert.equal((await listPlugins('personal', me)).length, 1);
});

test('uninstall and reinstall releases the name', async () => {
  const me = owner();
  await installPlugin({ manifest: manifestInput }, { scope: 'personal', owner: me });
  await uninstallPlugin('expense-tool', { scope: 'personal', owner: me });
  const again = await installPlugin({ manifest: manifestInput }, { scope: 'personal', owner: me });
  assert.equal(again.ok, true);
});

test('enable/disable unknown plugin fails', async () => {
  const me = owner();
  assert.equal((await enablePlugin('nope', { scope: 'personal', owner: me })).ok, false);
  assert.equal((await disablePlugin('nope', { scope: 'personal', owner: me })).ok, false);
});

test('scope limit is enforced', async () => {
  const me = owner();
  for (let n = 0; n < 50; n += 1) {
    const made = await installPlugin({ manifest: { ...manifestInput, name: `plugin-${n}` } }, { scope: 'personal', owner: me });
    assert.equal(made.ok, true, `plugin-${n}`);
  }
  assert.equal((await listPlugins('personal', me)).length, 50);
  const extra = await installPlugin({ manifest: { ...manifestInput, name: 'one-too-many' } }, { scope: 'personal', owner: me });
  assert.equal(extra.ok, false);
  assert.equal(extra.status, 409);
});

test('the storage key is built from clean parts only', () => {
  assert.equal(pluginKey('personal', 'abc-123'), 'plugins:user:abc-123');
  assert.equal(pluginKey('workspace', 'a/b c'), 'plugins:workspace:abc');
  assert.equal(pluginKey('unknown', 'x'), 'plugins:user:x', 'an unknown scope cannot reach the workspace store');
  assert.equal(pluginKey('personal', ''), 'plugins:user:unknown');
  assert.equal(pluginComponentsKey('p'), 'plugin-components:p');
  assert.equal(pluginConfigKey('p'), 'plugin-config:p');
});

test('concurrent installs of different plugins both succeed', async () => {
  const me = owner();
  const [a, b] = await Promise.all([
    installPlugin({ manifest: { ...manifestInput, name: 'plugin-a' } }, { scope: 'personal', owner: me }),
    installPlugin({ manifest: { ...manifestInput, name: 'plugin-b' } }, { scope: 'personal', owner: me }),
  ]);
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.equal((await listPlugins('personal', me)).length, 2);
});
