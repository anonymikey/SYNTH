import test from 'node:test';
import assert from 'node:assert/strict';
import { nativeCalls, parseCall } from '../lib/tool-calls.js';

test('parseCall reads the text tool-call JSON SYNTH asks for', () => {
  assert.deepEqual(parseCall(' {"tool":"web#read","input":{"url":"https://example.com"}} '), { tool: 'web#read', input: { url: 'https://example.com' } });
});

test('OpenAI-style tool_calls become SYNTH tool calls', () => {
  const calls = nativeCalls([{ name: 'web#search', args: '{"query":"playwright","limit":3}' }]);
  assert.deepEqual(calls, [{ tool: 'web#search', input: { query: 'playwright', limit: 3 } }]);
});

test('a call wrapped in the function name (Cloudflare Workers AI) is understood', () => {
  const wrapped = JSON.stringify({ tool: 'web#search', input: { query: 'playwright', limit: 5 } });
  assert.deepEqual(nativeCalls([{ name: wrapped, args: '{}' }]), [
    { tool: 'web#search', input: { query: 'playwright', limit: 5 } },
  ]);
});

test('an empty native call reports a parse error instead of running a tool', () => {
  assert.deepEqual(nativeCalls([{ name: '', args: '' }]), [{ error: 'The tool call had no "tool" id.' }]);
  assert.deepEqual(nativeCalls([]), []);
});
