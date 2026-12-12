import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECTORS,
  CONNECTOR_CATEGORIES,
  connectorDraft,
  connectorForConnection,
  connectorsFor,
  findConnector,
} from '../lib/connector-catalog.js';
import { CONNECTOR_ICONS } from '../lib/connector-icons.js';
import { isReadTool, normalizeConnection } from '../lib/connections.js';

test('the catalog covers every category with a stable, unique id', () => {
  const ids = CONNECTORS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  const used = new Set(CONNECTORS.map((item) => item.category));
  for (const category of CONNECTOR_CATEGORIES) {
    if (category === 'All' || category === 'Custom') continue;
    assert.ok(used.has(category), `no connector in ${category}`);
    assert.ok(connectorsFor({ category }).length >= 2, `${category} has at least two connectors`);
  }
  assert.ok(CONNECTORS.length >= 24);
});

test('every connector has a real brand mark, a blurb, links and example prompts', () => {
  for (const item of CONNECTORS) {
    const mark = CONNECTOR_ICONS[item.icon];
    assert.ok(mark, `${item.id} has no icon`);
    assert.match(mark.hex, /^#[0-9A-Fa-f]{6}$/);
    assert.ok(mark.d.length > 20, `${item.id} icon path is too short`);
    assert.ok(item.blurb.length > 20, `${item.id} has no blurb`);
    assert.ok(item.prompts.length >= 3, `${item.id} has too few prompts`);
    for (const prompt of item.prompts) assert.ok(prompt.length > 20 && prompt.length <= 140, `${item.id} prompt length`);
    assert.match(item.docs, /^https:\/\//, `${item.id} docs link`);
    assert.match(item.website, /^https:\/\//, `${item.id} website link`);
    assert.match(item.privacy, /^https:\/\//, `${item.id} privacy link`);
  }
});

test('a connector with a server address can be saved as a read-only connection', () => {
  const withServer = CONNECTORS.filter((item) => item.server);
  assert.ok(withServer.length >= 24, 'most connectors publish a server address');
  for (const item of withServer) {
    const url = new URL(item.server);
    assert.equal(url.protocol, 'https:', `${item.id} uses https`);
    const draft = connectorDraft(item);
    assert.equal(draft.url, item.server);
    assert.equal(draft.auth, 'oauth');
    assert.equal(draft.name, item.id);
    // The server address itself passes the connection checks once sign-in values exist.
    const check = normalizeConnection({
      ...draft,
      clientId: 'client-123456',
      clientSecretEnv: 'SYNTH_CONNECTION_CLIENT_SECRET',
      authorizationEndpoint: 'https://auth.example.com/authorize',
      tokenEndpoint: 'https://auth.example.com/token',
      allowedTools: 'search',
    });
    assert.equal(check.ok, true, `${item.id}: ${check.error || ''}`);
  }
});

test('search and category tabs narrow the list', () => {
  assert.equal(connectorsFor({ category: 'Custom' }).length, 0, 'custom is not a catalog tab');
  assert.equal(connectorsFor({ category: 'Nope' }).length, CONNECTORS.length, 'an unknown tab shows all');
  const design = connectorsFor({ query: 'figma' });
  assert.deepEqual(design.map((item) => item.id), ['figma']);
  assert.ok(connectorsFor({ query: 'search' }).length >= 2, 'a word in the blurb matches');
  assert.equal(connectorsFor({ query: 'zzzz' }).length, 0);
  assert.ok(connectorsFor({ category: 'Finance' }).every((item) => item.category === 'Finance'));
});

test('a saved connection maps back to its catalog entry', () => {
  assert.equal(findConnector('notion').name, 'Notion');
  assert.equal(findConnector('nope'), null);
  assert.equal(connectorForConnection({ name: 'linear', url: 'https://example.com' }).id, 'linear');
  assert.equal(connectorForConnection({ name: 'my-server', url: 'https://mcp.stripe.com/' }).id, 'stripe');
  assert.equal(connectorForConnection({ name: 'my-server', url: 'https://mcp.example.com/mcp' }), null);
  assert.equal(connectorForConnection(null), null);
});

test('only read-looking tool names are offered in the allow-list', () => {
  for (const name of ['search', 'notion-search', 'list_issues', 'readPage', 'fetchPage', 'describe_table']) {
    assert.equal(isReadTool(name), true, name);
  }
  for (const name of ['create_page', 'send_message', 'deleteRow', 'updateIssue', 'postComment', 'runQuery', '']) {
    assert.equal(isReadTool(name), false, name);
  }
});
