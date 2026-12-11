import test from 'node:test';
import assert from 'node:assert/strict';
import { SsrfError, assertApprovedUrl, checkAddress, isAddress, pinnedLookup, resolveTarget, safeFetch } from '../lib/ssrf.js';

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

test('IPv6 loopback, IPv4-mapped and unique-local forms are refused', () => {
  const blocked = [
    ['::1', 'loopback'],
    ['0:0:0:0:0:0:0:1', 'loopback'],
    ['::', 'unspecified'],
    ['::ffff:127.0.0.1', 'loopback'],
    ['::ffff:7f00:1', 'loopback'],
    ['::ffff:169.254.169.254', 'metadata'],
    ['fc00::1', 'private'],
    ['fd12:3456::1', 'private'],
    ['fdff:ffff::1', 'private'],
    ['[fd00:ec2::254]', 'metadata'],
    ['[::ffff:10.0.0.1]', 'private'],
  ];
  for (const [address, reason] of blocked) {
    const check = checkAddress(address);
    assert.equal(check.ok, false, `${address} must be blocked`);
    assert.equal(check.reason, reason, `${address} reason`);
  }
  assert.equal(checkAddress('2606:2800:220:1::1').ok, true);
  assert.equal(checkAddress('2a00:1450:4001:80f::200e').ok, true);
});

test('the shared, benchmark, reserved and multicast ranges are blocked at their edges', () => {
  const blocked = [
    ['100.64.0.0', 'shared'],
    ['100.64.0.1', 'shared'],
    ['100.127.255.255', 'shared'],
    ['198.18.0.0', 'benchmark'],
    ['198.18.0.1', 'benchmark'],
    ['198.19.255.255', 'benchmark'],
    ['192.0.0.0', 'reserved'],
    ['192.0.0.8', 'reserved'],
    ['192.0.0.255', 'reserved'],
    ['224.0.0.0', 'multicast'],
    ['224.0.0.1', 'multicast'],
    ['239.255.255.255', 'multicast'],
  ];
  for (const [address, reason] of blocked) {
    const check = checkAddress(address);
    assert.equal(check.ok, false, `${address} must be blocked`);
    assert.equal(check.reason, reason, `${address} reason`);
  }
  // The addresses just outside each range stay usable.
  for (const address of ['100.63.255.255', '100.128.0.1', '198.17.255.255', '198.20.0.0', '192.0.1.1', '223.255.255.255']) {
    assert.equal(checkAddress(address).ok, true, `${address} boundary`);
  }
});

test('the unspecified, NAT64 and 6to4 IPv6 ranges are blocked', () => {
  const blocked = [
    ['::', 'unspecified'],
    ['0:0:0:0:0:0:0:0', 'unspecified'],
    ['64:ff9b::', 'translator'],
    ['64:ff9b::7f00:1', 'translator'],
    ['64:ff9b::a00:1', 'translator'],
    ['64:ff9b:1::1', 'translator'],
    ['2002::', 'six-to-four'],
    ['2002:7f00:1::', 'six-to-four'],
    ['2002:c0a8:101::1', 'six-to-four'],
  ];
  for (const [address, reason] of blocked) {
    const check = checkAddress(address);
    assert.equal(check.ok, false, `${address} must be blocked`);
    assert.equal(check.reason, reason, `${address} reason`);
  }
  // A 6to4 address is refused before any request is sent.
  return assert.rejects(
    () => safeFetch('https://[2002:7f00:1::]/mcp', { send: async () => ({ status: 200, text: '{}' }) }),
    (error) => error instanceof SsrfError && error.reason === 'six-to-four',
  );
});

test('a decimal, hex or octal IPv4 form cannot slip past the URL parser', async () => {
  for (const url of ['https://2130706433/mcp', 'https://0x7f000001/mcp', 'https://0177.0.0.1/mcp', 'https://127.1/mcp', 'https://0/mcp']) {
    await assert.rejects(
      () => resolveTarget(url),
      (error) => error instanceof SsrfError && ['loopback', 'this-network', 'address', 'metadata'].includes(error.reason),
      url,
    );
  }
  // A number without dots is never a host name, even when it is not a valid address.
  assert.equal(checkAddress('2130706433').ok, false);
  assert.equal(checkAddress('0x7f000001').ok, false);
  assert.equal(checkAddress('0.0.0.0').ok, false);
});

test('the checked address is pinned, so a second DNS answer is never used', async () => {
  let lookups = 0;
  const lookup = async () => {
    lookups += 1;
    return [{ address: lookups === 1 ? '93.184.216.34' : '10.0.0.7', family: 4 }];
  };
  let seenAddress = '';
  const result = await safeFetch('https://rebind.example.com/mcp', {
    lookup,
    send: async ({ address }) => { seenAddress = address; return { status: 200, headers: {}, text: '{"ok":true}' }; },
  });
  assert.equal(result.ok, true);
  assert.equal(seenAddress, '93.184.216.34');
  assert.equal(result.addresses[0], '93.184.216.34');
  assert.equal(lookups, 1, 'DNS is asked once for the whole request');
});

test('the pinned lookup answers with the checked address and never asks DNS', () => {
  const dns = pinnedLookup('93.184.216.34');
  dns('evil.example.com', {}, (error, address, family) => {
    assert.equal(error, null);
    assert.equal(address, '93.184.216.34');
    assert.equal(family, 4);
  });
  dns('evil.example.com', { all: true }, (error, list) => {
    assert.equal(error, null);
    assert.deepEqual(list, [{ address: '93.184.216.34', family: 4 }]);
  });
  const v6 = pinnedLookup('2606:2800:220:1::1');
  v6('evil.example.com', {}, (error, address, family) => {
    assert.equal(address, '2606:2800:220:1::1');
    assert.equal(family, 6);
  });
});

test('every redirect hop is checked again before it is sent', async () => {
  const hosts = [];
  const lookup = async (name) => {
    hosts.push(name);
    return [{ address: name === 'third.example.com' ? '169.254.169.254' : '93.184.216.34', family: 4 }];
  };
  let sent = 0;
  await assert.rejects(
    () => safeFetch('https://first.example.com/mcp', {
      lookup,
      send: async ({ url }) => {
        sent += 1;
        const next = url.hostname === 'first.example.com' ? 'https://second.example.com/mcp' : 'https://third.example.com/mcp';
        return { status: 302, headers: { location: next }, text: '' };
      },
    }),
    (error) => error.reason === 'metadata',
  );
  assert.equal(sent, 2, 'the third host is refused before it is sent');
  assert.deepEqual(hosts, ['first.example.com', 'second.example.com', 'third.example.com']);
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
