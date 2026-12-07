// Rendered page reading: some pages are only a JavaScript shell, so a plain fetch or a text extractor hands
// back "You need to enable JavaScript to run this app." instead of the page.
//
// Playwright itself cannot run on this deployment: an answer has to finish inside a 60-second serverless
// function and a Playwright browser binary is far larger than the bundle limit. The same Chrome work is done
// by managed browsers instead, in this order:
//   1. Cloudflare Browser Rendering (free tier, and it shares the account credentials SYNTH already holds),
//   2. Microlink's keyless endpoint (free, rate limited) as the last resort.

const MAX_HTML = 900000;
const UA = 'SYNTH/1.0 (assistant tools)';

// A page rendered once is reused for a couple of minutes: an answer often reads the same link twice
// (web#read, then web#render), and every managed browser costs quota and seconds.
const CACHE_MS = 120000;
const CACHE_LIMIT = 12;
const cache = new Map();

// A reader that answers "quota spent" is skipped for a while, so it does not add its delay to every read.
const COOLDOWN_MS = 600000;
const cooldown = new Map();
const cooling = (id) => (cooldown.get(id) || 0) > Date.now();
const cool = (id, error) => { if (/\b(?:401|403|429)\b/.test(error?.message || '')) cooldown.set(id, Date.now() + COOLDOWN_MS); };

function remember(url, out) {
  cache.delete(url);
  cache.set(url, { at: Date.now(), out });
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  return out;
}

export function resetRenderState() {
  cache.clear();
  cooldown.clear();
}

export class RenderError extends Error {
  constructor(message, { retryable = true } = {}) {
    super(message);
    this.name = 'RenderError';
    this.retryable = retryable;
  }
}

const clip = (value, limit) => {
  const text = String(value ?? '');
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
};

export const browserRenderingReady = () => {
  const accountId = String(process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const token = String(process.env.CLOUDFLARE_API_TOKEN || '').trim();
  return /^[a-f0-9]{32}$/i.test(accountId) && Boolean(token);
};

const ENTITIES = { '&nbsp;': ' ', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>', '&amp;': '&', '&mdash;': '—', '&ndash;': '–', '&hellip;': '…', '&rsquo;': '’', '&lsquo;': '‘' };

// Keeps the words a reader can see: scripts, styles and inline SVG are dropped, block tags become line breaks.
export function cleanRenderedHtml(html) {
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<(script|style|noscript|template|svg|canvas|iframe|object|embed)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(?:p|div|section|article|header|footer|main|aside|li|ul|ol|tr|table|h[1-6]|blockquote|pre|form|nav)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, (match) => ENTITIES[match.toLowerCase()] ?? ' ')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Markdown from a browser service still carries images and link targets a model does not need.
export function markdownText(markdown) {
  return String(markdown || '')
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function frontTitle(markdown) {
  const front = String(markdown || '').match(/^---\n([\s\S]*?)\n---/);
  return clip(String(front?.[1] || '').match(/^title:\s*["']?(.+?)["']?\s*$/m)?.[1] || '', 180);
}

// How many characters of actual page text a reader gave back, ignoring extractor furniture.
export function visibleSize(value) {
  const cleaned = String(value || '')
    .replace(/^\s*(?:Title|URL Source|Published Time|Warning|Markdown Content):.*$/gim, ' ')
    .replace(/<\/?[a-z][^>]*>/gi, ' ');
  return cleaned.replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim().length;
}

async function requestJson(url, { method = 'GET', headers, body, ms = 8000 }, fetchImpl = fetch) {
  let response;
  try {
    response = await fetchImpl(url, {
      method,
      body,
      headers: { 'User-Agent': UA, Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(ms),
    });
  } catch (error) {
    const slow = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    throw new RenderError(slow ? 'The browser took too long to load the page.' : 'The browser service could not be reached.');
  }
  if (!response.ok) {
    const detail = clip(String(await response.text().catch(() => '')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), 120);
    throw new RenderError(`The browser service answered HTTP ${response.status}${detail ? `: ${detail}` : ''}`);
  }
  try {
    return await response.json();
  } catch {
    throw new RenderError('The browser service sent an unreadable answer.');
  }
}

async function cloudflareRender(url, ms, fetchImpl) {
  const accountId = String(process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const token = String(process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const json = await requestJson(`https://api.cloudflare.com/client/v4/accounts/${accountId}/browser-rendering/markdown`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, gotoOptions: { waitUntil: 'networkidle2', timeout: 9000 } }),
    ms,
  }, fetchImpl);
  const markdown = typeof json?.result === 'string' ? json.result : '';
  if (!markdown.trim()) {
    const why = (json?.errors || []).map((entry) => entry?.message).filter(Boolean).join('; ');
    throw new RenderError(why ? `Browser Rendering said: ${clip(why, 120)}` : 'Browser Rendering returned no page content.');
  }
  return { text: markdownText(markdown), title: frontTitle(markdown) };
}

async function microlinkRender(url, ms, fetchImpl) {
  const endpoint = new URL('https://api.microlink.io/');
  endpoint.searchParams.set('url', url);
  endpoint.searchParams.set('meta', 'false');
  endpoint.searchParams.set('data.html.selector', 'body');
  endpoint.searchParams.set('data.html.attr', 'html');
  const json = await requestJson(endpoint.href, { ms }, fetchImpl);
  const html = String(json?.data?.html || '');
  if (json?.status !== 'success' || !html.trim()) {
    const why = json?.data?.url || json?.message || '';
    throw new RenderError(why ? `The render service said: ${clip(why, 120)}` : 'The render service returned no page content.');
  }
  return { text: cleanRenderedHtml(html.slice(0, MAX_HTML)) };
}

// Tries each managed browser once with whatever time is left, and reports which ones were used.
export async function renderPage(url, { timeoutMs = 16000, fetchImpl = fetch } = {}) {
  const key = String(url || '');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return { ...hit.out, cached: true };

  const started = Date.now();
  const providersTried = [];
  const problems = [];
  const budget = (share) => Math.max(2500, Math.min(share, timeoutMs - (Date.now() - started)));

  if (browserRenderingReady() && !cooling('cloudflare')) {
    providersTried.push('cloudflare');
    try {
      const out = await cloudflareRender(url, budget(9000), fetchImpl);
      if (visibleSize(out.text) >= 200) return remember(key, { ...out, provider: 'cloudflare', providersTried });
      problems.push('Browser Rendering returned almost no text.');
    } catch (error) {
      cool('cloudflare', error);
      problems.push(error.message);
    }
  }

  if (!cooling('microlink')) {
    providersTried.push('microlink');
    try {
      const out = await microlinkRender(url, budget(8000), fetchImpl);
      if (visibleSize(out.text) >= 200) return remember(key, { ...out, provider: 'microlink', providersTried });
      problems.push('The render service returned almost no text.');
    } catch (error) {
      cool('microlink', error);
      problems.push(error.message);
    }
  }

  if (!problems.length) problems.push('No browser reader is free right now, so a plain read is the better next step.');
  throw new RenderError(`Could not render that page: ${clip(problems.join(' '), 160)}`);
}
