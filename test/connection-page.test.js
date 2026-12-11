import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { connectionPage, escapeHtml, refusalMessage, safeLink } from '../lib/connection-page.js';

test('a script payload in the provider error is escaped as text', async () => {
  const payload = '<script>alert(1)</script>';
  const response = connectionPage({ title: 'Sign-in was cancelled', message: refusalMessage(payload), status: 400 });
  const html = await response.text();
  assert.equal(html.includes('<script>'), false);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(response.status, 400);
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  // The return address never leaves the site through a referrer, and a sniffed type cannot run.
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('the callback route never writes the query string to a log', async () => {
  const route = await readFile(new URL('../app/api/connections/callback/route.js', import.meta.url), 'utf8');
  assert.equal(/console\s*\./.test(route), false, 'the callback route must not log');
  assert.equal(/log\s*\(/.test(route), false, 'the callback route must not call a logger');
  // The signed-in token or the one-time state must never be put in a log or a redirect.
  assert.equal(/console\.\w+\([^)]*(?:url|code|state|token)/i.test(route), false);
});

test('an attribute break-out in the message cannot start a new tag or a new attribute', async () => {
  const html = await connectionPage({ message: '" onmouseover="alert(1)" <img src=x onerror=alert(1)>' }).text();
  assert.equal(html.includes('onmouseover="alert'), false);
  assert.equal(html.includes('<img'), false);
  assert.match(html, /&quot; onmouseover=&quot;alert\(1\)&quot;/);
});

test('the title is escaped too', async () => {
  const html = await connectionPage({ title: '<b>Sign-in</b>' }).text();
  assert.equal(html.includes('<b>'), false);
  assert.match(html, /&lt;b&gt;Sign-in&lt;\/b&gt;/);
});

test('only a path on this site is a valid return link', async () => {
  assert.equal(safeLink('/app'), '/app');
  assert.equal(safeLink('/app?tab=connections'), '/app?tab=connections');
  assert.equal(safeLink('https://evil.example.com/app'), '/app');
  assert.equal(safeLink('//evil.example.com'), '/app');
  assert.equal(safeLink('javascript:alert(1)'), '/app');
  const html = await connectionPage({ link: 'https://evil.example.com/x' }).text();
  assert.equal(html.includes('evil.example.com'), false);
  assert.match(html, /href="\/app"/);
});

test('the provider error code is cut short and framed as text', () => {
  assert.match(refusalMessage('access_denied'), /access_denied/);
  assert.match(refusalMessage(''), /did not allow the sign-in/);
  assert.equal(refusalMessage('x'.repeat(200)).length < 160, true);
  assert.equal(escapeHtml("<a href='x'>"), '&lt;a href=&#39;x&#39;&gt;');
});
