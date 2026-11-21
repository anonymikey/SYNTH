import { makeSource } from './sources.js';

const ENDPOINT = 'https://mcp.parallel.ai/mcp';
const PROTOCOL_VERSION = '2026-07-28';
const MAX_RESPONSE_BYTES = 180_000;
const MAX_TEXT = 6000;
const ALLOWED_TOOLS = new Set(['web_search', 'web_fetch']);
let nextId = 1;

export class ParallelMcpError extends Error {
  constructor(message, { retryable = true, status = 0 } = {}) {
    super(message);
    this.name = 'ParallelMcpError';
    this.retryable = retryable;
    this.status = status;
  }
}

const clip = (value, limit) => {
  const text = String(value ?? '');
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
};
const cleanText = (value, limit = MAX_TEXT) => String(value ?? '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, limit);

async function readLimited(response, limit = MAX_RESPONSE_BYTES) {
  if (!response.body?.getReader) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > limit) throw new ParallelMcpError('Parallel returned an oversized response.');
    return text;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => {});
        throw new ParallelMcpError('Parallel returned an oversized response.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock?.();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}

function parseSse(text, id) {
  const messages = [];
  for (const block of String(text).split(/\r?\n\r?\n/)) {
    const data = block.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('\n');
    if (!data || data === '[DONE]') continue;
    try { messages.push(JSON.parse(data)); } catch { /* ignore non-JSON keepalives */ }
  }
  return messages.find((message) => message?.id === id) || messages.at(-1) || null;
}

function rpcMessage(text, contentType, id) {
  let message;
  try {
    message = /text\/event-stream/i.test(contentType)
      ? parseSse(text, id)
      : JSON.parse(text);
  } catch {
    throw new ParallelMcpError('Parallel returned an unreadable response.');
  }
  if (!message || message.id !== id) throw new ParallelMcpError('Parallel returned an incomplete response.');
  if (message.error) throw new ParallelMcpError('Parallel could not complete the web request.');
  if (!message.result || typeof message.result !== 'object') throw new ParallelMcpError('Parallel returned an incomplete response.');
  if (message.result.isError === true) throw new ParallelMcpError('Parallel could not complete the web request.');
  return message.result;
}

export async function callParallelMcp(name, args, { fetchImpl = globalThis.fetch, timeoutMs = 6500 } = {}) {
  if (!ALLOWED_TOOLS.has(name)) throw new ParallelMcpError('That Parallel tool is not enabled.', { retryable: false });
  if (typeof fetchImpl !== 'function') throw new ParallelMcpError('Parallel is temporarily unavailable.');
  const id = nextId++;
  const params = {
    name,
    arguments: args,
    _meta: {
      'io.modelcontextprotocol/protocolVersion': PROTOCOL_VERSION,
      'io.modelcontextprotocol/clientInfo': { name: 'SYNTH', version: '1.0.0' },
      'io.modelcontextprotocol/clientCapabilities': {},
    },
  };
  const body = { jsonrpc: '2.0', id, method: 'tools/call', params };
  let response;
  try {
    response = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': PROTOCOL_VERSION,
        'Mcp-Method': 'tools/call',
        'Mcp-Name': name,
      },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new ParallelMcpError(error?.name === 'TimeoutError' || error?.name === 'AbortError'
      ? 'Parallel took too long to respond.'
      : 'Parallel is temporarily unreachable.', { retryable: true });
  }
  let text;
  try { text = await readLimited(response); }
  catch (error) {
    if (error instanceof ParallelMcpError) throw error;
    throw new ParallelMcpError('Parallel returned an unreadable response.');
  }
  if (!response.ok) {
    throw new ParallelMcpError(response.status === 429
      ? 'Parallel is rate-limited right now.'
      : response.status >= 500
        ? 'Parallel is temporarily unavailable.'
        : 'Parallel could not accept the request.', {
          status: response.status,
          retryable: response.status === 408 || response.status === 425 || response.status === 429 || response.status >= 500,
        });
  }
  return rpcMessage(text, response.headers.get('content-type') || '', id);
}

function parseToolPayload(result) {
  if (result?.structuredContent && typeof result.structuredContent === 'object') return { data: result.structuredContent, text: '' };
  const blocks = Array.isArray(result?.content) ? result.content : [];
  const text = blocks.filter((block) => block?.type === 'text' && typeof block.text === 'string').map((block) => block.text).join('\n').trim();
  if (text) {
    try {
      const data = JSON.parse(text);
      if (data && typeof data === 'object' && !Array.isArray(data)) return { data, text };
    } catch { /* plain-text tool result */ }
  }
  return { data: null, text };
}

function resultSnippet(result) {
  const excerpts = Array.isArray(result?.excerpts) ? result.excerpts : [];
  return cleanText(result?.snippet || result?.excerpt || result?.content || excerpts.join(' '), 1000);
}

function normalizeSearch(result, limit) {
  const { data, text } = parseToolPayload(result);
  const items = Array.isArray(data?.results) ? data.results.slice(0, limit) : [];
  const rows = [];
  const sources = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const snippet = resultSnippet(item);
    const source = makeSource(item.url, cleanText(item.title, 180), snippet);
    if (!source) continue;
    sources.push(source);
    const published = item.publish_date ? `\nPublished: ${cleanText(item.publish_date, 60)}` : '';
    rows.push(`${rows.length + 1}. ${source.title}\n${source.url}${published}${snippet ? `\n${clip(snippet, 500)}` : ''}`);
  }
  const fallbackText = cleanText(text, MAX_TEXT);
  return {
    text: clip(rows.length ? rows.join('\n\n') : fallbackText || 'No results.', MAX_TEXT),
    summary: rows.length ? `${rows.length} result${rows.length === 1 ? '' : 's'}` : 'no results',
    sources,
    provider: 'parallel',
    providersTried: ['parallel'],
    excludeFromLearning: true,
  };
}

function normalizeFetch(result, url) {
  const { data, text } = parseToolPayload(result);
  const item = Array.isArray(data?.results) ? data.results[0] : data;
  const content = cleanText(item?.full_content || item?.content || item?.text || resultSnippet(item), MAX_TEXT - 200);
  const title = cleanText(item?.title || '', 180);
  const source = makeSource(item?.url || url, title, content);
  const plainText = content || cleanText(text, MAX_TEXT - 200);
  if (!plainText) throw new ParallelMcpError('Parallel did not return readable page content.');
  return {
    text: clip(plainText, MAX_TEXT),
    summary: source?.title || `${Math.min(plainText.length, 99999)} characters`,
    ...(source ? { sources: [source] } : {}),
    provider: 'parallel',
    providersTried: ['parallel'],
    excludeFromLearning: true,
  };
}

function makeSearchQueries(query) {
  const stop = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'how', 'in', 'is', 'it', 'of', 'on', 'or', 'the', 'to', 'what', 'when', 'where', 'which', 'who', 'why', 'with']);
  const words = String(query).replace(/https?:\/\/\S+/gi, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) || [];
  const useful = words.filter((word) => !stop.has(word.toLowerCase()));
  const primary = useful.length ? useful.slice(0, 6) : words.slice(0, 6);
  while (primary.length < 3) primary.push(['latest', 'information', 'web'][primary.length]);
  const queries = [primary.join(' ')];
  if (useful.length > 6) {
    const secondary = useful.slice(3, 9);
    if (secondary.length >= 3) queries.push(secondary.join(' '));
  }
  return queries;
}

export async function parallelWebSearch(query, limit = 5, options = {}) {
  const objective = `Find current, reliable web information about: ${clip(String(query).trim(), 280)}`;
  const result = await callParallelMcp('web_search', {
    objective,
    search_queries: makeSearchQueries(String(query).trim()),
  }, options);
  return normalizeSearch(result, Math.max(1, Math.min(8, Number(limit) || 5)));
}

export async function parallelWebFetch(url, options = {}) {
  const result = await callParallelMcp('web_fetch', {
    urls: [url],
    objective: 'Extract the useful page text and details for answering the user.',
    full_content: false,
  }, options);
  return normalizeFetch(result, url);
}

export const parallelMcpEndpoint = ENDPOINT;
