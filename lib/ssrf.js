// Server-side request guard for approved connections.
// Only https on port 443, only public addresses. Every redirect hop is checked again, and the
// connection is pinned to the address that was checked, so a second DNS answer cannot move the
// request to a private address (DNS rebinding). Response size and time are always bounded.
import { lookup as dnsLookup } from 'node:dns/promises';
import https from 'node:https';

export const SSRF_LIMITS = Object.freeze({ timeoutMs: 8000, maxBytes: 262144, maxRedirects: 3, port: '443' });

export class SsrfError extends Error {
  constructor(message, { reason = 'blocked', status = 400 } = {}) {
    super(message);
    this.name = 'SsrfError';
    this.reason = reason;
    this.status = status;
  }
}

// Addresses that must never be reached, even when a server claims they are useful.
export const METADATA_IPS = Object.freeze([
  '169.254.169.254', // AWS, GCP, Azure, OpenStack
  '169.254.170.2',   // AWS ECS credentials
  '100.100.100.200', // Alibaba Cloud
  'fd00:ec2::254',   // AWS IPv6
  'metadata.google.internal',
  'metadata.goog',
]);

const V4_BLOCKS = [
  [['0.0.0.0'], 8, 'this-network'],
  [['10.0.0.0'], 8, 'private'],
  [['100.64.0.0'], 10, 'shared'],
  [['127.0.0.0'], 8, 'loopback'],
  [['169.254.0.0'], 16, 'link-local'],
  [['172.16.0.0'], 12, 'private'],
  [['192.0.0.0'], 24, 'reserved'],
  [['192.0.2.0'], 24, 'documentation'],
  [['192.168.0.0'], 16, 'private'],
  [['198.18.0.0'], 15, 'benchmark'],
  [['198.51.100.0'], 24, 'documentation'],
  [['203.0.113.0'], 24, 'documentation'],
  [['224.0.0.0'], 4, 'multicast'],
  [['240.0.0.0'], 4, 'reserved'],
];

const BLOCKED_HOST = /^(?:localhost|localhost\..*|.*\.localhost|.*\.local|.*\.internal|.*\.lan|.*\.home|.*\.arpa|metadata\.google\.internal|metadata\.goog)$/;

const octets = (value) => {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(value || '').trim());
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  return parts.some((part) => part > 255) ? null : parts;
};
const number = (parts) => ((parts[0] * 256 + parts[1]) * 256 + parts[2]) * 256 + parts[3];
const inBlock = (parts, base, bits) => {
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return ((number(parts) & mask) >>> 0) === ((number(octets(base)) & mask) >>> 0);
};
const mappedV4 = (value) => {
  const dotted = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(value);
  if (dotted) return dotted[1];
  const pair = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(value);
  if (!pair) return '';
  const high = parseInt(pair[1], 16);
  const low = parseInt(pair[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
};

export const isAddress = (value) => {
  const text = String(value || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (octets(text)) return true;
  return /^[0-9a-f:.]+$/.test(text) && text.includes(':');
};

// One address in, a clear yes or no out. Everything else in this module relies on this check.
export function checkAddress(value) {
  const text = String(value || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!text) return { ok: false, reason: 'address' };
  if (METADATA_IPS.includes(text)) return { ok: false, reason: 'metadata' };

  const mapped = mappedV4(text);
  if (mapped) return checkAddress(mapped);

  const parts = octets(text);
  if (parts) {
    for (const [base, bits, reason] of V4_BLOCKS) {
      if (inBlock(parts, base[0], bits)) return { ok: false, reason };
    }
    return { ok: true, reason: '' };
  }

  if (!text.includes(':')) return { ok: false, reason: 'address' };
  if (text === '::' || text === '0:0:0:0:0:0:0:0') return { ok: false, reason: 'unspecified' };
  if (text === '::1' || text === '0:0:0:0:0:0:0:1') return { ok: false, reason: 'loopback' };
  if (/^fe[89ab][0-9a-f]:/.test(text) || text.startsWith('fe80:')) return { ok: false, reason: 'link-local' };
  if (/^f[cd][0-9a-f]{2}:/.test(text)) return { ok: false, reason: 'private' };
  if (/^ff[0-9a-f]{2}:/.test(text)) return { ok: false, reason: 'multicast' };
  if (/^2001:db8:/.test(text)) return { ok: false, reason: 'documentation' };
  // NAT64 and 6to4 wrap an IPv4 address. The wrapper can hide a private address, so block both.
  if (/^64:ff9b:/.test(text)) return { ok: false, reason: 'translator' };
  if (/^2002:/.test(text)) return { ok: false, reason: 'six-to-four' };
  return { ok: true, reason: '' };
}

// An approved server URL: https, port 443, no sign-in part, no fragment.
export function assertApprovedUrl(raw) {
  let url;
  try { url = new URL(String(raw || '').trim()); }
  catch { throw new SsrfError('The server URL is not valid.', { reason: 'url' }); }
  if (url.protocol !== 'https:') throw new SsrfError('A connection must use https.', { reason: 'scheme' });
  if (url.username || url.password) throw new SsrfError('The server URL must not contain a user name or password.', { reason: 'credentials' });
  if (url.port && url.port !== SSRF_LIMITS.port) throw new SsrfError('A connection must use port 443.', { reason: 'port' });
  if (url.href.length > 1000) throw new SsrfError('The server URL is too long.', { reason: 'url' });
  url.hash = '';
  return url;
}

// Resolves the host and rejects the whole host when any answer is private. The first checked
// address is returned for pinning.
export async function resolveTarget(raw, { lookup = dnsLookup } = {}) {
  const url = assertApprovedUrl(raw);
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOST.test(host)) throw new SsrfError('Only a public server can be connected.', { reason: 'host' });

  const literal = isAddress(host);
  // A number written as decimal, hex or a short dot form is never a host name. The URL parser
  // already rewrites most of these, so this is the second line of defence for a direct call.
  if (!literal && /^(?:[0-9]+|0x[0-9a-f]+|[0-9.]+)$/i.test(host)) {
    throw new SsrfError('That server address is not allowed. Use a normal host name.', { reason: 'address' });
  }
  let addresses;
  if (literal) addresses = [host];
  else {
    let list;
    try { list = await lookup(host, { all: true, verbatim: true }); }
    catch { throw new SsrfError('The server address could not be found.', { reason: 'dns', status: 502 }); }
    addresses = (Array.isArray(list) ? list : []).map((item) => String(item?.address || '')).filter(Boolean);
    if (!addresses.length) throw new SsrfError('The server address could not be found.', { reason: 'dns', status: 502 });
  }
  for (const address of addresses) {
    const check = checkAddress(address);
    if (!check.ok) throw new SsrfError('That server resolves to a private or reserved address. Connections must reach a public server.', { reason: check.reason });
  }
  return { url, addresses, pinned: addresses[0] };
}

const headerOf = (headers, name) => {
  if (!headers) return '';
  if (typeof headers.get === 'function') return String(headers.get(name) || '');
  const key = Object.keys(headers).find((item) => item.toLowerCase() === name);
  return key ? String(headers[key] || '') : '';
};

const familyOf = (address) => (isAddress(address) && String(address).includes(':') ? 6 : 4);

// The checked address is the only address a connection may use. The transport gets this `lookup`,
// so it never asks DNS a second time and a second answer cannot move the request.
export const pinnedLookup = (address) => (hostname, options, callback) => {
  const done = typeof options === 'function' ? options : callback;
  const opts = typeof options === 'function' ? {} : (options || {});
  if (opts.all === true) return done(null, [{ address, family: familyOf(address) }]);
  return done(null, address, familyOf(address));
};

// The default transport. `lookup` is pinned to the checked address, and the TLS server name
// stays the approved host, so a second DNS answer is never used.
export function httpsSend({ url, address, method = 'POST', headers = {}, body = '', maxBytes = SSRF_LIMITS.maxBytes, binary = false, signal } = {}) {
  return new Promise((resolve, reject) => {
    const request = https.request({
      protocol: 'https:',
      hostname: url.hostname,
      port: Number(url.port || 443),
      path: `${url.pathname}${url.search}`,
      method,
      headers,
      servername: url.hostname,
      lookup: pinnedLookup(address),
      timeout: SSRF_LIMITS.timeoutMs,
    }, (response) => {
      const chunks = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          request.destroy(new SsrfError('The server sent too much data.', { reason: 'size', status: 502 }));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => {
        const raw = Buffer.concat(chunks);
        resolve({
          status: response.statusCode || 0,
          headers: response.headers || {},
          // A zip bundle is not text, so binary callers get the bytes and no decoded string.
          text: binary ? '' : raw.toString('utf8'),
          buffer: raw,
          bytes: size,
        });
      });
      response.on('error', (error) => reject(error instanceof SsrfError ? error : new SsrfError('The server could not be reached.', { reason: 'network', status: 502 })));
    });
    request.on('timeout', () => request.destroy(new SsrfError('The server took too long to answer.', { reason: 'timeout', status: 504 })));
    request.on('error', (error) => reject(error instanceof SsrfError ? error : new SsrfError('The server could not be reached.', { reason: 'network', status: 502 })));
    if (signal) {
      if (signal.aborted) request.destroy(new SsrfError('The server took too long to answer.', { reason: 'timeout', status: 504 }));
      else signal.addEventListener('abort', () => request.destroy(new SsrfError('The server took too long to answer.', { reason: 'timeout', status: 504 })), { once: true });
    }
    if (body) request.write(body);
    request.end();
  });
}

// A guarded request that follows redirects itself, checking each new host. Returns a plain result;
// a blocked request throws SsrfError with a reason the caller can show.
export async function safeFetch(rawUrl, {
  method = 'POST',
  headers = {},
  body = '',
  timeoutMs = SSRF_LIMITS.timeoutMs,
  maxBytes = SSRF_LIMITS.maxBytes,
  maxRedirects = SSRF_LIMITS.maxRedirects,
  binary = false,
  lookup = dnsLookup,
  send = httpsSend,
} = {}) {
  const signal = AbortSignal.timeout(Math.max(1, Number(timeoutMs) || SSRF_LIMITS.timeoutMs));
  let current = String(rawUrl || '');
  for (let hop = 0; ; hop += 1) {
    const target = await resolveTarget(current, { lookup });
    let result;
    try {
      result = await send({ url: target.url, address: target.pinned, method, headers, body, maxBytes, binary, timeoutMs, signal });
    } catch (error) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || signal.aborted) {
        throw new SsrfError('The server took too long to answer.', { reason: 'timeout', status: 504 });
      }
      throw error instanceof SsrfError ? error : new SsrfError('The server could not be reached.', { reason: 'network', status: 502 });
    }
    const size = Number(result?.bytes ?? Buffer.byteLength(String(result?.text || ''), 'utf8')) || 0;
    if (size > maxBytes) throw new SsrfError('The server sent too much data.', { reason: 'size', status: 502 });
    const status = Number(result?.status) || 0;
    const location = headerOf(result?.headers, 'location');
    if ([301, 302, 303, 307, 308].includes(status) && location) {
      if (hop >= maxRedirects) throw new SsrfError('The server redirected too many times.', { reason: 'redirect', status: 502 });
      let next;
      try { next = new URL(location, target.url).href; }
      catch { throw new SsrfError('The server sent an invalid redirect.', { reason: 'redirect' }); }
      current = next;
      continue;
    }
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: result?.headers || {},
      text: binary ? '' : String(result?.text || ''),
      buffer: Buffer.isBuffer(result?.buffer) ? result.buffer : Buffer.from(String(result?.text || ''), 'utf8'),
      bytes: size,
      url: target.url.href,
      addresses: target.addresses,
      redirects: hop,
    };
  }
}
