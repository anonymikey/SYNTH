import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { callParallelMcp, parallelWebSearch, parallelMcpEndpoint } from '../lib/parallel-mcp-client.js';

const searchPayload = { results: [{ title: 'Fallback source', url: 'https://example.org/article', excerpts: ['Useful public excerpt.'] }] };
const mcpResponse = (id, data = searchPayload) => new Response(JSON.stringify({
  jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(data) }] },
}), { status: 200, headers: { 'content-type': 'application/json' } });

test('Parallel MCP uses anonymous Streamable HTTP and normalizes web results', async () => {
  let request;
  const out = await parallelWebSearch('public web lookup', 2, { fetchImpl: async (url, init) => {
    request = { url, init, body: JSON.parse(init.body) };
    return mcpResponse(request.body.id);
  } });
  assert.equal(request.url, parallelMcpEndpoint);
  assert.equal(request.body.method, 'tools/call');
  assert.equal(request.body.params.name, 'web_search');
  assert.equal(request.init.headers['MCP-Protocol-Version'], '2026-07-28');
  assert.equal('Authorization' in request.init.headers, false);
  assert.match(out.text, /Fallback source/);
  assert.equal(out.provider, 'parallel');
  assert.equal(out.excludeFromLearning, true);
  assert.equal(out.sources[0].url, 'https://example.org/article');
});

test('MCP rejects mismatched response IDs and network failure safely', async () => {
  await assert.rejects(() => callParallelMcp('web_search', { objective: 'test', search_queries: ['public web lookup'] }, {
    fetchImpl: async () => new Response(JSON.stringify({ jsonrpc: '2.0', id: 999, result: {} }), { status: 200, headers: { 'content-type': 'application/json' } }),
  }), /incomplete response/);
  await assert.rejects(() => callParallelMcp('web_search', {}, { fetchImpl: async () => { throw new Error('network'); } }), /unreachable/);
});

test('SYNTH web search/read chain tries Parallel and learning filters the marker', async () => {
  const tools = await readFile(new URL('../lib/tools.js', import.meta.url), 'utf8');
  const learn = await readFile(new URL('../lib/learn.js', import.meta.url), 'utf8');
  const chat = await readFile(new URL('../components/Chat.js', import.meta.url), 'utf8');
  assert.match(tools, /parallelWebSearch\(query, n/);
  assert.match(tools, /parallelWebFetch\(url/);
  assert.match(tools, /fallbackPlan\(id, safeInput\)/);
  assert.match(learn, /eligibleLearningEvents\(await recent\(300\)\)/);
  assert.match(chat, /excludeFromLearning: tools\.some/);
});
