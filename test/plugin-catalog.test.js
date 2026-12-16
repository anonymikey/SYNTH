import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEATURED_PLUGINS, PLUGIN_SECTIONS, PLUGIN_SOURCE, PLUGIN_TABS,
  findCatalogPlugin, iconKeyFor, iconUrlFor, mapMarketplace, mapMarketplaceEntry, marketplacePage, pluginsFor,
} from '../lib/plugin-catalog.js';
import snapshot from '../lib/plugin-marketplace-snapshot.js';

const raw = [
  { name: 'github', description: 'Official GitHub MCP server', author: { name: 'Anthropic' }, category: 'productivity', source: './external_plugins/github', homepage: 'https://github.com/anthropics/claude-plugins-official/tree/main/external_plugins/github' },
  { name: 'frontend-design', description: 'Frontend design skill for UI work', author: { name: 'Anthropic' }, category: 'development', source: './plugins/frontend-design' },
  { name: 'superpowers', description: 'Core skills library for Claude Code', category: 'development', source: { source: 'url', url: 'https://github.com/obra/superpowers.git', sha: 'abc123' } },
  { name: 'commit-commands', description: 'Commands for git commit workflows', author: { name: 'Anthropic' }, category: 'productivity', source: './plugins/commit-commands' },
  { name: 'acme-notes', displayName: 'Acme Notes', description: 'Notes for teams', author: { name: 'Acme' }, category: 'productivity', tags: ['notes'], source: { source: 'git-subdir', url: 'https://github.com/acme/notes.git', path: 'plugins/notes', ref: 'main' }, version: '2.1.0' },
  { name: 'acme-web', description: 'Web tools', author: { name: 'Acme' }, homepage: 'https://www.acme.com/tools', source: './plugins/acme-web' },
  { name: 'claude-lsp', description: 'Anthropic helper', author: { name: 'Anthropic' }, source: './plugins/claude-lsp' },
  { name: 'discord', description: 'Discord bridge', source: './external_plugins/discord' },
  { name: 'fakechat', description: 'Local chat', source: './external_plugins/fakechat' },
  { name: 'github', description: 'A duplicate that must be dropped', author: { name: 'Anthropic' }, source: './plugins/github' },
];

test('the directory is the real Claude plugin list', () => {
  assert.equal(PLUGIN_SOURCE.site, 'https://claude.com/marketplace/plugins');
  assert.match(PLUGIN_SOURCE.url, /^https:\/\/raw\.githubusercontent\.com\/anthropics\/claude-plugins-official\//);
  assert.equal(marketplacePage('github'), 'https://claude.com/marketplace/plugins/github');
  assert.ok(FEATURED_PLUGINS.includes('github'));
});

test('one directory entry becomes the shape the panel uses', () => {
  const entry = mapMarketplaceEntry(raw.find((item) => item.name === 'acme-notes'));
  assert.equal(entry.name, 'acme-notes');
  assert.equal(entry.displayName, 'Acme Notes');
  assert.equal(entry.author, 'Acme');
  assert.equal(entry.version, '2.1.0');
  assert.deepEqual(entry.tags, ['notes']);
  assert.equal(entry.source.kind, 'git-subdir');
  assert.equal(entry.source.path, 'plugins/notes');
  assert.equal(entry.section, 'community');
  assert.ok(entry.icon.text && entry.icon.color);
  assert.equal(mapMarketplaceEntry({ description: 'no name' }), null);
});

test('the real brand mark is used when the directory names a brand', () => {
  assert.equal(iconKeyFor({ name: 'github' }), 'github');
  assert.equal(iconKeyFor({ name: 'notion-research' }), 'notion');
  assert.equal(iconKeyFor({ name: 'google-drive' }), 'googledrive');
  assert.equal(iconKeyFor({ name: 'acme-notes', author: 'Acme' }), '');
});

test('every plugin gets a real icon link when it has a site, repo or Anthropic author', () => {
  const site = mapMarketplaceEntry(raw.find((item) => item.name === 'acme-web'));
  assert.equal(site.connector, '');
  assert.equal(site.iconUrl, 'https://icons.duckduckgo.com/ip3/acme.com.ico');
  const repo = mapMarketplaceEntry(raw.find((item) => item.name === 'acme-notes'));
  assert.equal(repo.iconUrl, 'https://github.com/acme.png?size=96');
  const anthropic = mapMarketplaceEntry(raw.find((item) => item.name === 'claude-lsp'));
  assert.equal(anthropic.iconUrl, 'https://github.com/anthropics.png?size=96');
  assert.equal(iconUrlFor({ name: 'github', connector: 'github' }), '');
  assert.equal(iconUrlFor({ name: 'local-only', author: 'Someone' }), '');
  const github = mapMarketplaceEntry(raw.find((item) => item.name === 'github'));
  assert.equal(github.connector, 'github');
  assert.equal(github.iconUrl, '');
  const discord = mapMarketplaceEntry(raw.find((item) => item.name === 'discord'));
  assert.equal(discord.iconUrl, 'https://icons.duckduckgo.com/ip3/discord.com.ico');
  const fakechat = mapMarketplaceEntry(raw.find((item) => item.name === 'fakechat'));
  assert.equal(fakechat.iconUrl, 'https://icons.duckduckgo.com/ip3/claude.com.ico');
});

test('every plugin in the saved real directory has an icon', () => {
  const entries = mapMarketplace({ plugins: snapshot });
  assert.ok(entries.length > 300);
  const missing = entries.filter((entry) => !entry.connector && !entry.iconUrl).map((entry) => entry.name);
  assert.deepEqual(missing, []);
});

test('the directory is sorted, unique and split into real sections', () => {
  const entries = mapMarketplace({ plugins: raw });
  assert.deepEqual(entries.map((item) => item.name), ['acme-notes', 'acme-web', 'claude-lsp', 'commit-commands', 'discord', 'fakechat', 'frontend-design', 'github', 'superpowers']);
  assert.equal(entries.find((item) => item.name === 'commit-commands').section, 'anthropic');
  assert.equal(entries.find((item) => item.name === 'github').section, 'featured');
  assert.equal(entries.find((item) => item.name === 'frontend-design').section, 'featured');
  assert.equal(entries.find((item) => item.name === 'superpowers').section, 'featured');
  assert.equal(entries.find((item) => item.name === 'acme-notes').section, 'community');
  for (const section of PLUGIN_SECTIONS) {
    assert.ok(entries.some((item) => item.section === section.id), `no plugin in ${section.id}`);
  }
  assert.deepEqual(mapMarketplace({}), []);
});

test('the tabs and the search narrow the directory', () => {
  const entries = mapMarketplace({ plugins: raw });
  assert.equal(pluginsFor(entries, { tab: 'All' }).length, entries.length);
  assert.ok(pluginsFor(entries, { tab: 'Connectors' }).every((item) => Boolean(item.connector)));
  assert.ok(pluginsFor(entries, { tab: 'Skills' }).every((item) => !item.connector));
  assert.deepEqual(pluginsFor(entries, { query: 'no-such-plugin' }), []);
  assert.ok(pluginsFor(entries, { query: 'github' }).some((item) => item.name === 'github'));
  assert.ok(pluginsFor(entries, { query: 'acme notes' }).some((item) => item.name === 'acme-notes'));
  assert.equal(findCatalogPlugin(entries, 'superpowers')?.displayName, 'superpowers');
  assert.equal(findCatalogPlugin(entries, 'missing'), null);
  assert.deepEqual(PLUGIN_TABS, ['All', 'Connectors', 'Skills']);
});
