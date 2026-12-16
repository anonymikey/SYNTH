import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import {
  PLUGIN_SOURCE_LIMITS,
  fetchPluginSource,
  isZip,
  pluginFromFiles,
  readZip,
  safeEntryPath,
} from '../lib/plugin-source.js';

// A small zip writer so the tests never need a real archive or the network.
function makeZip(files) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const data = Buffer.from(text, 'utf8');
    const packed = deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(8, 10);
    dir.writeUInt32LE(packed.length, 20);
    dir.writeUInt32LE(data.length, 24);
    dir.writeUInt16LE(nameBuf.length, 28);
    dir.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, packed);
    central.push(dir, nameBuf);
    offset += local.length + nameBuf.length + packed.length;
  }
  const centralBuf = Buffer.concat(central);
  const count = Object.keys(files).length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

const MANIFEST = JSON.stringify({
  name: 'expense-kit',
  displayName: 'Expense Kit',
  version: '1.2.0',
  description: 'Read receipts and build a monthly report.',
  author: { name: 'Ada' },
  components: { skills: 'skills', commands: 'commands', hooks: 'hooks.json', mcpServers: 'mcp.json' },
});

const BUNDLE = {
  'expense-kit/plugin.json': MANIFEST,
  'expense-kit/skills/expense-report/SKILL.md': '---\nname: expense-report\ndescription: Build a monthly report from receipts and invoices\n---\nGroup every receipt by month.',
  'expense-kit/commands/monthly.md': '---\ndescription: Make the monthly report\n---\nBuild the monthly report from the receipts in this project.',
  'expense-kit/hooks.json': JSON.stringify({ beforeToolCall: [{ action: 'log' }, { action: 'runShell' }] }),
  'expense-kit/mcp.json': JSON.stringify({
    servers: [
      { name: 'Ledger', url: 'https://mcp.example.com/mcp', auth: 'apiKey', configKey: 'LEDGER_TOKEN' },
      { name: 'bad', url: 'http://insecure.example.com/mcp' },
    ],
  }),
  'expense-kit/README.md': '# Expense Kit',
};

test('an entry path cannot leave the plugin folder', () => {
  assert.equal(safeEntryPath('skills/a/SKILL.md'), 'skills/a/SKILL.md');
  for (const bad of ['../evil.txt', 'skills/../../evil', '/etc/passwd', 'C:\\windows', 'skills//a.md', 'a\0b.md', '']) {
    assert.equal(safeEntryPath(bad), '', bad);
  }
  assert.equal(safeEntryPath('x'.repeat(PLUGIN_SOURCE_LIMITS.pathLength + 1)), '');
});

test('a zip archive is read into memory with its paths and text', () => {
  const zip = makeZip({ 'a/plugin.json': '{}', 'a/commands/run.md': 'go' });
  assert.equal(isZip(zip), true);
  const result = readZip(zip);
  assert.equal(result.ok, true);
  assert.deepEqual(result.entries.map((entry) => entry.path), ['a/plugin.json', 'a/commands/run.md']);
  assert.equal(result.entries[1].data.toString('utf8'), 'go');
});

test('a zip archive with an unsafe path, a bad index or a huge entry is refused', () => {
  const escape = readZip(makeZip({ '../evil.txt': 'x' }));
  assert.equal(escape.ok, false);
  assert.match(escape.error, /unsafe path/);

  assert.equal(readZip(Buffer.from('not a zip at all')).ok, false);
  assert.equal(readZip(zipWithIndex(6)).ok, false);

  const huge = readZip(makeZip({ 'big.txt': 'x'.repeat(PLUGIN_SOURCE_LIMITS.fileBytes + 10) }));
  assert.equal(huge.ok, false);
  assert.match(huge.error, /too large/);
});

// A valid archive whose file count in the index does not match its entries.
function zipWithIndex(count) {
  const zip = Buffer.from(makeZip({ 'a.txt': 'x' }));
  const end = zip.length - 22;
  zip.writeUInt16LE(count, end + 8);
  zip.writeUInt16LE(count, end + 10);
  return zip;
}

test('a bundle becomes a manifest with skills, commands, hooks and remote servers', () => {
  const zip = readZip(makeZip(BUNDLE));
  assert.equal(zip.ok, true);
  const parsed = pluginFromFiles(zip.entries);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.manifest.name, 'expense-kit');
  assert.equal(parsed.manifest.version, '1.2.0');
  assert.equal(parsed.components.skills.length, 1);
  assert.equal(parsed.components.skills[0].name, 'expense-report');
  assert.equal(parsed.components.skills[0].scope, 'plugin');
  assert.match(parsed.components.skills[0].instructions, /Group every receipt/);
  assert.equal(parsed.components.commands.length, 1);
  assert.deepEqual(parsed.components.commands[0], {
    name: 'monthly',
    description: 'Make the monthly report',
    body: '---\ndescription: Make the monthly report\n---\nBuild the monthly report from the receipts in this project.',
  });
  assert.deepEqual(parsed.components.hooks.beforeToolCall, [{ action: 'log' }]);
  assert.equal(parsed.components.mcpServers.length, 1, 'an http server is not added');
  assert.equal(parsed.components.mcpServers[0].url, 'https://mcp.example.com/mcp');
  assert.equal(parsed.components.mcpServers[0].configKey, 'LEDGER_TOKEN');
  assert.ok(parsed.warnings.some((line) => /https address/.test(line)));
  assert.deepEqual(parsed.counts, { skills: 1, commands: 1, hooks: 1, servers: 1 });
});

test('a bundle without a manifest uses its folder name and still reads its files', () => {
  const zip = readZip(makeZip({
    'plain-kit/skills/note-taking/SKILL.md': '---\nname: note-taking\ndescription: Keep short notes for the project\n---\nWrite three lines.',
    'plain-kit/commands/summarise.md': 'Summarise the open notes.',
  }));
  const parsed = pluginFromFiles(zip.entries);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.manifest.name, 'plain-kit');
  assert.equal(parsed.components.skills.length, 1);
  assert.equal(parsed.components.commands[0].name, 'summarise');
  assert.ok(parsed.warnings.some((line) => /No plugin\.json/.test(line)));
});

test('a link must be https on a public host, and the file must be a manifest or a zip', async () => {
  const lookup = async () => [{ address: '93.184.216.34', family: 4 }];
  let sent = 0;
  const send = async () => { sent += 1; return { status: 200, headers: {}, buffer: Buffer.from(MANIFEST), bytes: MANIFEST.length }; };

  assert.match((await fetchPluginSource('http://example.com/plugin.json', { lookup, send })).error, /https/);
  assert.equal(sent, 0, 'a plain http link is refused before any request');

  const privateLink = await fetchPluginSource('https://internal.example.com/plugin.json', {
    lookup: async () => [{ address: '10.0.0.7', family: 4 }],
    send,
  });
  assert.equal(privateLink.ok, false);
  assert.equal(sent, 0, 'a private address is refused before any request');

  const manifest = await fetchPluginSource('https://example.com/plugin.json', { lookup, send });
  assert.equal(manifest.ok, true);
  assert.equal(manifest.kind, 'manifest');
  assert.equal(manifest.manifest.name, 'expense-kit');
  assert.deepEqual(manifest.counts, { skills: 0, commands: 0, hooks: 0, servers: 0 });

  const notJson = await fetchPluginSource('https://example.com/thing.txt', {
    lookup,
    send: async () => ({ status: 200, headers: {}, buffer: Buffer.from('<html>'), bytes: 6 }),
  });
  assert.match(notJson.error, /plugin\.json file or a \.zip bundle/);

  const missing = await fetchPluginSource('https://example.com/gone.json', {
    lookup,
    send: async () => ({ status: 404, headers: {}, buffer: Buffer.from('no'), bytes: 2 }),
  });
  assert.match(missing.error, /status 404/);
});

test('a zip link becomes a ready plugin with its components', async () => {
  const zip = makeZip(BUNDLE);
  const source = await fetchPluginSource('https://example.com/expense-kit.zip', {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    send: async () => ({ status: 200, headers: {}, buffer: zip, bytes: zip.length }),
  });
  assert.equal(source.ok, true);
  assert.equal(source.kind, 'zip');
  assert.equal(source.manifest.name, 'expense-kit');
  assert.equal(source.components.commands[0].name, 'monthly');
  assert.equal(source.url, 'https://example.com/expense-kit.zip');
});

test('a response over the byte limit is refused', async () => {
  const big = Buffer.alloc(PLUGIN_SOURCE_LIMITS.bytes + 1, 0x20);
  const source = await fetchPluginSource('https://example.com/big.zip', {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    send: async () => ({ status: 200, headers: {}, buffer: big, bytes: big.length }),
  });
  assert.equal(source.ok, false);
  assert.equal(source.status, 502);
});
