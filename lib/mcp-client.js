// A small MCP client for owner-approved read-only servers.
// Every request goes through the SSRF guard (https, public address, pinned DNS, size and time limit).
// Tool names are allow-listed per connection, arguments are checked against the tool's own JSON schema,
// and the answer is treated as untrusted data.
import { CONNECTION_LIMITS, neutralize, redactSecrets, sanitizeToolText, signatureOf, toolAllowed, validateArguments } from './connections.js';
import { safeFetch } from './ssrf.js';

export const MCP_PROTOCOL_VERSION = '2025-06-18';
const MAX_BYTES = 180000;
const CACHE_MS = 60000;
const cache = new Map();
let nextId = 1;

export class McpError extends Error {
  constructor(message, { reason = 'server', status = 0 } = {}) {
    super(message);
    this.name = 'McpError';
    this.reason = reason;
    this.status = status;
  }
}

export function clearToolCache() { cache.clear(); }
const clip = (value, limit) => { const text = String(value ?? ''); return text.length > limit ? `${text.slice(0, limit - 1)}…` : text; };

const headerOf = (headers, name) => {
  if (!headers) return '';
  if (typeof headers.get === 'function') return String(headers.get(name) || '');
  const key = Object.keys(headers).find((item) => item.toLowerCase() === name);
  return key ? String(headers[key] || '') : '';
};

// A fake transport is used in tests. In production every call is a guarded request.
function transport({ fetchImpl, lookup }) {
  if (fetchImpl) {
    return async (url, options) => {
      const response = await fetchImpl(url, options);
      if (!response) throw new McpError('The server did not answer.', { reason: 'network' });
      const status = Number(response.status) || 0;
      return {
        ok: typeof response.ok === 'boolean' ? response.ok : status >= 200 && status < 300,
        status,
        headers: response.headers || {},
        text: String(response.text ?? ''),
      };
    };
  }
  return (url, options) => safeFetch(url, { ...options, maxBytes: MAX_BYTES, lookup });
}

function parseMessage(text, contentType, id) {
  const messages = [];
  if (/text\/event-stream/i.test(String(contentType || ''))) {
    for (const block of String(text || '').split(/\r?\n\r?\n/)) {
      const data = block.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('\n');
      if (!data || data === '[DONE]') continue;
      try { messages.push(JSON.parse(data)); } catch { /* keepalive */ }
    }
  } else {
    try { messages.push(JSON.parse(String(text || ''))); } catch { throw new McpError('The server sent an unreadable answer.', { reason: 'response' }); }
  }
  const message = messages.find((item) => item && item.id === id) || messages.at(-1);
  if (!message) throw new McpError('The server sent an incomplete answer.', { reason: 'response' });
  if (message.error) throw new McpError(clip(neutralize(message.error.message || 'The server refused the request.'), 180), { reason: 'rpc' });
  if (!message.result || typeof message.result !== 'object') throw new McpError('The server sent an incomplete answer.', { reason: 'response' });
  return message.result;
}

async function rpc(send, url, { method, params = {}, notification = false }, headers, { silent = false } = {}) {
  const id = nextId++;
  const payload = notification ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id, method, params };
  let response;
  try {
    response = await send(url, { method: 'POST', headers, body: JSON.stringify(payload) });
  } catch (error) {
    const message = error?.reason === 'timeout'
      ? 'The server took too long to answer.'
      : error?.name === 'SsrfError' ? error.message : 'The server could not be reached.';
    throw new McpError(message, { reason: error?.reason || 'network' });
  }
  const sessionId = headerOf(response.headers, 'mcp-session-id');
  if (!response.ok) throw new McpError(`The server answered HTTP ${response.status || 'error'}.`, { reason: 'status', status: response.status });
  if (silent) return { result: null, sessionId };
  return { result: parseMessage(response.text, headerOf(response.headers, 'content-type'), id), sessionId };
}

function normalizeTool(connection, tool, ignoreAllowList = false) {
  const name = String(tool?.name || '').trim();
  if (!name || (!ignoreAllowList && !toolAllowed(connection, name))) return null;
  const description = clip(neutralize(tool?.description || ''), CONNECTION_LIMITS.descriptionChars);
  const schema = tool?.inputSchema && typeof tool.inputSchema === 'object' ? tool.inputSchema : { type: 'object', properties: {}, additionalProperties: false };
  return {
    name,
    description,
    inputSchema: schema,
    title: clip(neutralize(tool?.title || name), 80),
    signature: signatureOf(schema),
  };
}

// Lists the read-only tools of one connection. The answer is cached for a minute per version.
export async function listMcpTools({ connection, fetchImpl, lookup, accessToken = '', timeoutMs = 6000, now = Date.now(), ignoreAllowList = false } = {}) {
  if (!connection) return { ok: false, reason: 'connection', error: 'That connection was not found.' };
  if (connection.enabled === false || connection.killed === true) return { ok: false, reason: 'disabled', error: 'This connection is turned off.' };
  if (connection.access !== 'read') return { ok: false, reason: 'access', error: 'Only read-only tools are enabled.' };

  const cacheKey = `${connection.id}:${connection.version}:${connection.url}`;
  const hit = cache.get(cacheKey);
  if (hit && now - hit.at < CACHE_MS) return { ok: true, tools: hit.tools, cached: true };

  const send = transport({ fetchImpl, lookup });
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'MCP-Protocol-Version': MCP_PROTOCOL_VERSION,
    ...(accessToken ? { Authorization: `Bearer ${String(accessToken)}` } : {}),
  };

  let sessionId = '';
  try {
    const init = await rpc(send, connection.url, {
      method: 'initialize',
      params: { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: 'SYNTH', version: '1.0.0' } },
    }, headers);
    sessionId = init.sessionId || '';
    await rpc(send, connection.url, { method: 'notifications/initialized', notification: true }, { ...headers, ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}) }, { silent: true }).catch(() => {});
  } catch { /* a stateless server may not need the handshake */ }

  let listed;
  try {
    listed = await rpc(send, connection.url, { method: 'tools/list', params: {} }, { ...headers, ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}) });
  } catch (error) {
    return { ok: false, reason: error?.reason || 'server', error: error instanceof McpError ? error.message : 'The server could not list its tools.' };
  }

  const raw = Array.isArray(listed.result?.tools) ? listed.result.tools : [];
  const tools = raw.slice(0, CONNECTION_LIMITS.tools * 4).map((tool) => normalizeTool(connection, tool, ignoreAllowList)).filter(Boolean);
  // Only allow-listed tools are kept, even when the server offers more. A discovery read keeps
  // the whole list so the owner can allow the read-only names, and is never cached.
  if (!ignoreAllowList) cache.set(cacheKey, { at: now, tools });
  return { ok: true, tools, cached: false };
}

// Calls one read-only tool. Unknown tools, unknown arguments and write names are refused before
// any network call. The text comes back neutralised and with any known secret removed.
export async function callMcpTool({
  connection,
  tool,
  args,
  accessToken = '',
  fetchImpl,
  lookup,
  timeoutMs = 8000,
  secrets = [],
  now = Date.now(),
} = {}) {
  if (!connection) return { ok: false, reason: 'connection', error: 'That connection was not found.' };
  if (connection.enabled === false || connection.killed === true) return { ok: false, reason: 'disabled', error: 'This connection is turned off.' };
  if (connection.access !== 'read') return { ok: false, reason: 'access', error: 'Only read-only tools are enabled.' };
  if (!toolAllowed(connection, tool)) return { ok: false, reason: 'tool', error: 'That tool is not allowed on this connection.' };

  const listed = await listMcpTools({ connection, fetchImpl, lookup, accessToken, timeoutMs: Math.min(timeoutMs, 6000), now });
  if (!listed.ok) return { ok: false, reason: listed.reason, error: listed.error };
  const found = listed.tools.find((item) => item.name === tool);
  if (!found) return { ok: false, reason: 'tool', error: 'That tool is not offered by the server.' };

  const checked = validateArguments(found.inputSchema, args);
  if (!checked.ok) return { ok: false, retryable: true, reason: 'arguments', error: checked.error };

  const send = transport({ fetchImpl, lookup });
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'MCP-Protocol-Version': MCP_PROTOCOL_VERSION,
    ...(accessToken ? { Authorization: `Bearer ${String(accessToken)}` } : {}),
  };
  let answer;
  try {
    answer = await rpc(send, connection.url, { method: 'tools/call', params: { name: tool, arguments: checked.args } }, headers);
  } catch (error) {
    const timeout = error?.reason === 'timeout';
    return {
      ok: false,
      reason: error?.reason || 'network',
      retryable: timeout,
      error: timeout ? 'The connected service took too long to answer.' : (error instanceof McpError ? error.message : 'The connected service did not answer.'),
    };
  }

  const result = answer.result || {};
  if (result.isError === true) {
    const detail = Array.isArray(result.content)
      ? result.content.filter((block) => block?.type === 'text' && typeof block.text === 'string').map((block) => block.text).join(' ')
      : '';
    return { ok: false, reason: 'tool-error', error: clip(neutralize(redactSecrets(detail, secrets)) || 'The tool reported an error.', 200) };
  }

  const text = Array.isArray(result.content)
    ? result.content.filter((block) => block?.type === 'text' && typeof block.text === 'string').map((block) => block.text).join('\n')
    : '';
  const structured = result.structuredContent && typeof result.structuredContent === 'object'
    ? JSON.stringify(result.structuredContent, null, 2)
    : '';
  const raw = text || structured;
  if (!raw.trim()) return { ok: false, reason: 'empty', error: 'The tool returned no data.' };

  const clean = sanitizeToolText(raw, { secrets });
  return {
    ok: true,
    text: clean,
    summary: `${found.title || tool} · ${Buffer.byteLength(raw, 'utf8')} bytes`,
    bytes: Buffer.byteLength(raw, 'utf8'),
    tool: tool,
    untrusted: true,
  };
}
