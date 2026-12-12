import test from 'node:test';
import assert from 'node:assert/strict';
import { installPlugin } from '../lib/plugin-store.js';
import { pluginRuntime, runHook, applyHooks } from '../lib/plugin-runtime.js';
import { clearToolCache } from '../lib/mcp-client.js';

const KEY = 'd'.repeat(64);
process.env.SYNTH_TOKEN_KEY = KEY;

const SCHEMA = { type: 'object', properties: { q: { type: 'string' } } };
const ALL_TOOLS = [{ name: 'search', description: 'Search things.', inputSchema: SCHEMA }];

function fakeServer({ tools = ALL_TOOLS, result = { content: [{ type: 'text', text: 'found it' }] } } = {}) {
  return async (url, options) => {
    const message = JSON.parse(String(options.body || '{}'));
    let body;
    if (message.method === 'initialize') body = { jsonrpc: '2.0', id: message.id, result: { protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'fake', version: '1' } } };
    else if (message.method === 'notifications/initialized') body = { jsonrpc: '2.0' };
    else if (message.method === 'tools/list') body = { jsonrpc: '2.0', id: message.id, result: { tools } };
    else if (message.method === 'tools/call') body = { jsonrpc: '2.0', id: message.id, result };
    else body = { jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'Unknown method' } };
    return { ok: true, status: 200, headers: { 'content-type': 'application/json' }, text: JSON.stringify(body) };
  };
}

let counter = 0;
const owner = () => `owner_${Date.now()}_${counter++}`;

const manifest = (name) => ({
  name,
  displayName: name,
  version: '1.0.0',
  description: 'plugin',
  author: { name: 'A' },
  license: 'MIT',
  keywords: [],
  components: { skills: 'skills/', commands: 'commands/', hooks: 'hooks.json', mcpServers: 'mcp.json' },
  userConfig: [],
});

test('runHook and applyHooks handle the fixed action set', () => {
  let r = runHook({ action: 'addContext', text: 'extra' }, { context: 'base' });
  assert.equal(r.context.context, 'base\n\nextra');
  r = runHook({ action: 'requireConfirmation', message: 'ok?' }, {});
  assert.equal(r.context.needsConfirmation, true);
  assert.equal(r.context.confirmationMessage, 'ok?');
  r = runHook({ action: 'log' }, { log: [] });
  assert.equal(r.context.log.length, 1);
  const blocked = runHook({ action: 'block', reason: 'no' }, {});
  assert.equal(blocked.blocked, true);
  assert.equal(blocked.context.blocked, true);

  const applied = applyHooks([{ action: 'addContext', text: 'a' }, { action: 'block', reason: 'stop' }, { action: 'addContext', text: 'b' }], { context: '' });
  assert.equal(applied.blocked, true);
  assert.equal(applied.reason, 'stop');
  assert.match(applied.context.context, /a/);
  assert.doesNotMatch(applied.context.context || '', /b/);
});

test('runtime merges skills, commands and hooks from an installed plugin', async () => {
  const me = owner();
  const name = `plugin-${Date.now()}`;
  const components = {
    skills: [{ name: 's1', description: 'skill one', instructions: '# do' }],
    commands: [{ name: 'do-thing', body: 'run it' }],
    hooks: { beforeToolCall: [{ action: 'log' }] },
  };
  const installed = await installPlugin({ manifest: manifest(name), components }, { scope: 'personal', owner: me });
  assert.equal(installed.ok, true);

  const runtime = await pluginRuntime({ userId: me, fetchImpl: fakeServer() });
  assert.equal(runtime.skills.length, 1);
  assert.equal(runtime.skills[0].plugin, name);
  assert.equal(runtime.commands.length, 1);
  assert.equal(runtime.commands[0].name, 'do-thing');
  assert.equal(runtime.hooks.beforeToolCall.length, 1);
});

test('runtime exposes plugin MCP tools and can call them', async () => {
  clearToolCache();
  const me = owner();
  const name = `plugin-${Date.now()}`;
  const components = {
    mcpServers: [{ name: 'srv', url: 'https://mcp.example.com/mcp', auth: 'none', allowedTools: ['search'] }],
  };
  await installPlugin({ manifest: manifest(name), components }, { scope: 'personal', owner: me });

  const runtime = await pluginRuntime({ userId: me, fetchImpl: fakeServer() });
  assert.equal(runtime.tools.length, 1);
  assert.match(runtime.tools[0].id, /^plugin:/);

  const result = await runtime.run(runtime.tools[0].id, { q: 'hi' });
  assert.equal(result.ok, true);
  assert.match(result.text, /found it/);
});

test('disabled plugin contributes nothing', async () => {
  const me = owner();
  const name = `plugin-${Date.now()}`;
  await installPlugin({ manifest: manifest(name), components: { skills: [{ name: 's' }] }, enabled: false }, { scope: 'personal', owner: me });
  const runtime = await pluginRuntime({ userId: me });
  assert.equal(runtime.skills.filter((s) => s.plugin === name).length, 0);
});

test('empty runtime returns empty shape', async () => {
  const me = owner();
  const runtime = await pluginRuntime({ userId: me });
  assert.deepEqual(runtime.tools, []);
  assert.deepEqual(runtime.skills, []);
  assert.deepEqual(runtime.commands, []);
  assert.ok(runtime.hooks);
});
