import test from 'node:test';
import assert from 'node:assert/strict';
import { SsrfError, assertApprovedUrl, checkAddress, isAddress, safeFetch } from '../lib/ssrf.js';

const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];

test('every private, loopback, link-local and metadata range is refused', () => {
  const blocked = [
    ['10.0.0.5', 'private'],
    ['172.16.4.4', 'private'],
    ['172.31.255.255', 'private'],
    ['192.168.1.10', 'private'],
    ['127.0.0.1', 'loopback'],
    ['127.9.9.9', 'loopback'],
    ['169.254.169.254', 'metadata'],
    ['169.254.1.1', 'link-local'],
    ['100.100.100.200', 'metadata'],
    ['100.64.0.1', 'shared'],
    ['0.0.0.0', 'this-network'],
    ['224.0.0.1', 'multicast'],
    ['240.0.0.1', 'reserved'],
    ['::1', 'loopback'],
    ['fe80::1', 'link-local'],
    ['fd00:ec2::254', 'metadata'],
    ['fc00::1', 'private'],
    ['::ffff:127.0.0.1', 'loopback'],
    ['::ffff:10.0.0.1', 'private'],
  ];
  for (const [address, reason] of blocked) {
    const check = checkAddress(address);
    assert.equal(check.ok, false, `${address} must be blocked`);
    assert.equal(check.reason, reason, `${address} reason`);
  }
  assert.equal(checkAddress('93.184.216.34').ok, true);
  assert.equal(checkAddress('2606:2800:220:1:248:1893:25c8:1946').ok, true);
  assert.equal(isAddress('8.8.8.8'), true);
  assert.equal(isAddress('example.com'), false);
});

test('a connection must be https on port 443 and must not carry a sign-in', () => {
  assert.equal(assertApprovedUrl('https://mcp.example.com/mcp').href, 'https://mcp.example.com/mcp');
  assert.throws(() => assertApprovedUrl('http://mcp.example.com/mcp'), /https/);
  assert.throws(() => assertApprovedUrl('https://mcp.example.com:8443/mcp'), /443/);
  assert.throws(() => assertApprovedUrl('https://user:pass@mcp.example.com/mcp'), /user name/);
  assert.throws(() => assertApprovedUrl('not a url'), /not valid/);
});

test('a host that resolves to a private address is refused before any request', async () => {
  let sent = 0;
  await assert.rejects(
    () => safeFetch('https://internal.example.com/mcp', {
      lookup: async () => [{ address: '10.0.0.7', family: 4 }],
      send: async () => { sent += 1; return { status: 200, headers: {}, text: '{}' }; },
    }),
    (error) => error instanceof SsrfError && error.reason === 'private',
  );
  assert.equal(sent, 0);
});

test('one private address in a mixed DNS answer blocks the whole host', async () => {
  await assert.rejects(
    () => safeFetch('https://mixed.example.com/mcp', {
      lookup: async () => [{ address: '93.184.216.34', family: 4 }, { address: '192.168.0.5', family: 4 }],
      send: async () => ({ status: 200, headers: {}, text: '{}' }),
    }),
    (error) => error.reason === 'private',
  );
});

test('a local host name is refused', async () => {
  for (const host of ['localhost', 'metadata.google.internal', 'printer.local']) {
    await assert.rejects(() => safeFetch(`https://${host}/mcp`, { send: async () => ({ status: 200, text: '{}' }) }),
      (error) => error instanceof SsrfError && ['host', 'url'].includes(error.reason));
  }
});

test('a redirect to the metadata address is blocked', async () => {
  let calls = 0;
  await assert.rejects(
    () => safeFetch('https://public.example.com/mcp', {
      lookup: publicLookup,
      send: async () => {
        calls += 1;
        return { status: 302, headers: { location: 'https://169.254.169.254/latest/meta-data/iam/' }, text: '' };
      },
    }),
    (error) => error.reason === 'metadata',
  );
  assert.equal(calls, 1);
});

test('a redirect that changes the DNS answer cannot reach a private address (rebinding)', async () => {
  let answer = 0;
  const lookup = async () => {
    answer += 1;
    return answer === 1 ? [{ address: '93.184.216.34', family: 4 }] : [{ address: '127.0.0.1', family: 4 }];
  };
  await assert.rejects(
    () => safeFetch('https://rebind.example.com/mcp', {
      lookup,
      send: async () => ({ status: 307, headers: { Location: 'https://rebind.example.com/private' }, text: '' }),
    }),
    (error) => error.reason === 'loopback' || error.reason === 'private',
  );
  assert.equal(answer, 2);
});

test('a redirect loop is stopped', async () => {
  await assert.rejects(
    () => safeFetch('https://public.example.com/mcp', {
      lookup: publicLookup,
      maxRedirects: 2,
      send: async () => ({ status: 308, headers: { location: '/again' }, text: '' }),
    }),
    (error) => error.reason === 'redirect',
  );
});

test('a response larger than the limit is refused', async () => {
  await assert.rejects(
    () => safeFetch('https://public.example.com/mcp', {
      lookup: publicLookup,
      maxBytes: 64,
      send: async () => ({ status: 200, headers: {}, text: 'x'.repeat(65) }),
    }),
    (error) => error.reason === 'size',
  );
});

test('a slow server times out', async () => {
  await assert.rejects(
    () => safeFetch('https://slow.example.com/mcp', {
      lookup: publicLookup,
      timeoutMs: 25,
      send: ({ signal }) => new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      }),
    }),
    (error) => error.reason === 'timeout',
  );
});

test('a normal answer is returned with its size and hop count', async () => {
  const result = await safeFetch('https://public.example.com/mcp', {
    lookup: publicLookup,
    body: '{"jsonrpc":"2.0"}',
    send: async () => ({ status: 200, headers: { 'content-type': 'application/json' }, text: '{"ok":true}' }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.status, 200);
  assert.equal(result.bytes, 11);
  assert.equal(result.redirects, 0);
  assert.deepEqual(result.addresses, ['93.184.216.34']);
});
