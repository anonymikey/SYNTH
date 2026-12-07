import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { browserRenderingReady, cleanRenderedHtml, frontTitle, markdownText, renderPage, resetRenderState, visibleSize } from '../lib/browser-reader.js';

const ENV = ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'];
function env(accountId = '', token = '') {
  if (accountId) process.env.CLOUDFLARE_ACCOUNT_ID = accountId; else delete process.env.CLOUDFLARE_ACCOUNT_ID;
  if (token) process.env.CLOUDFLARE_API_TOKEN = token; else delete process.env.CLOUDFLARE_API_TOKEN;
}
const ACCOUNT = 'a'.repeat(32);
const longText = 'Excalidraw board canvas with shapes, libraries, export menu and collaboration controls. '.repeat(6);

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('rendered HTML keeps readable words and drops scripts, styles and noscript notices', () => {
  const text = cleanRenderedHtml('<body><noscript>You need to enable JavaScript</noscript><style>.a{color:red}</style><script>window.x = 1</script><h1>Board</h1><p>Draw &amp; share</p></body>');
  assert.equal(text, 'Board\nDraw & share');
  assert.equal(visibleSize('Title: Board\nURL Source: https://x.test/\n\nDraw a shape'), 'Draw a shape'.length);
});

test('browser markdown loses frontmatter, images and link targets', () => {
  const markdown = '---\ntitle: "Example Domain"\n---\n# Example Domain\n\n![logo](https://x.test/a.png) See [More information](https://iana.org).';
  assert.equal(frontTitle(markdown), 'Example Domain');
  assert.equal(markdownText(markdown), '# Example Domain\n\n See More information.');
});

test('a page without Cloudflare credentials is rendered by the free keyless service', async () => {
  resetRenderState();
  env();
  assert.equal(browserRenderingReady(), false);
  let requested = '';
  const out = await renderPage('https://excalidraw.com', {
    fetchImpl: async (url) => {
      requested = String(url);
      return json({ status: 'success', data: { html: `<div class="root">${longText}</div><script>noise()</script>` } });
    },
  });
  assert.match(requested, /^https:\/\/api\.microlink\.io\//);
  assert.match(requested, /url=https%3A%2F%2Fexcalidraw\.com/);
  assert.deepEqual(out.providersTried, ['microlink']);
  assert.equal(out.provider, 'microlink');
  assert.match(out.text, /Excalidraw board canvas/);
  assert.doesNotMatch(out.text, /noise\(\)/);
});

test('Cloudflare Browser Rendering is used first when the account credentials are present', async () => {
  resetRenderState();
  env(ACCOUNT, 'cf-token-for-render');
  assert.equal(browserRenderingReady(), true);
  let call = null;
  const out = await renderPage('https://excalidraw.com', {
    fetchImpl: async (url, init) => {
      call = { url: String(url), init, body: JSON.parse(init.body) };
      return json({ success: true, result: `---\ntitle: Excalidraw\n---\n# Excalidraw\n\n${longText}` });
    },
  });
  assert.equal(call.url, `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/browser-rendering/markdown`);
  assert.equal(call.init.headers.Authorization, 'Bearer cf-token-for-render');
  assert.equal(call.body.url, 'https://excalidraw.com');
  assert.equal(out.provider, 'cloudflare');
  assert.equal(out.title, 'Excalidraw');
  assert.deepEqual(out.providersTried, ['cloudflare']);
});

test('a refused Browser Rendering token falls through to the free service instead of failing', async () => {
  resetRenderState();
  env(ACCOUNT, 'cf-token-without-render-permission');
  const tried = [];
  const out = await renderPage('https://excalidraw.com', {
    fetchImpl: async (url) => {
      tried.push(String(url));
      if (String(url).startsWith('https://api.cloudflare.com/')) return json({ success: false, errors: [{ message: 'Authentication error' }] }, 403);
      return json({ status: 'success', data: { html: `<main>${longText}</main>` } });
    },
  });
  assert.equal(tried.length, 2);
  assert.deepEqual(out.providersTried, ['cloudflare', 'microlink']);
  assert.equal(out.provider, 'microlink');
});

test('when every browser refuses, the reader reports it as retryable instead of leaking a key', async () => {
  resetRenderState();
  env(ACCOUNT, 'cf-secret-token');
  await assert.rejects(() => renderPage('https://excalidraw.com', {
    fetchImpl: async (url) => (String(url).startsWith('https://api.cloudflare.com/')
      ? json({ success: false, errors: [{ message: 'Rate limit exceeded' }] }, 429)
      : json({ status: 'fail', message: 'Your daily rate limit has been reached.' })),
  }), (error) => {
    assert.equal(error.name, 'RenderError');
    assert.equal(error.retryable, true);
    assert.match(error.message, /Could not render that page/);
    assert.doesNotMatch(error.message, /cf-secret-token/);
    return true;
  });
});

test('a page rendered once is reused instead of spending the browser quota again', async () => {
  resetRenderState();
  env();
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return json({ status: 'success', data: { html: `<main>${longText}</main>` } });
  };
  const first = await renderPage('https://example.org/one', { fetchImpl });
  const second = await renderPage('https://example.org/one', { fetchImpl });
  assert.equal(calls, 1);
  assert.equal(first.cached, undefined);
  assert.equal(second.cached, true);
  assert.equal(second.text, first.text);
  await renderPage('https://example.org/two', { fetchImpl });
  assert.equal(calls, 2);
});

test('a reader that answers with a spent quota is skipped for later pages', async () => {
  resetRenderState();
  env();
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(String(url));
    return json({ status: 'fail', message: 'Your daily rate limit has been reached.' }, 429);
  };
  await assert.rejects(() => renderPage('https://a.test/', { fetchImpl }), /HTTP 429/);
  await assert.rejects(() => renderPage('https://b.test/', { fetchImpl }), /No browser reader is free right now/);
  assert.equal(asked.length, 1);
});

test('SYNTH exposes the browser reader as a tool and reaches for it when a read is thin', async () => {
  const tools = await readFile(new URL('../lib/tools.js', import.meta.url), 'utf8');
  const envExample = await readFile(new URL('../.env.example', import.meta.url), 'utf8');
  assert.match(tools, /id: 'web#render'/);
  assert.match(tools, /await renderPage\(url, \{ timeoutMs: 14000 \}\)/);
  assert.match(tools, /if \(thin\(\)\) \{\n\s+try \{\n\s+providersTried\.push\('render'\)/);
  assert.match(tools, /if \(id === 'web#render'\)/);
  assert.match(tools, /limited\(t\.run\(safeInput\), t\.ms \|\| 15000\)/);
  assert.match(envExample, /Browser Rendering/);
});
