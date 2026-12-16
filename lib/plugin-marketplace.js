// Reads the real Claude plugin directory and the files of one plugin.
// The directory file is fetched with the same guard as every other server request: https only,
// a public address only, a bounded size and a bounded time. The last good copy is kept in memory,
// and a bundled copy is used when the site cannot be read, so the panel always has real data.
// A plugin install reads only text files (plugin.json, SKILL.md, commands, hooks, mcp.json) and
// turns them into the same data-only shape as any other install. No plugin code is run.
import { createHash } from 'node:crypto';
import { getTemp, putTemp } from './db.js';
import { safeFetch } from './ssrf.js';
import { pluginFromFiles } from './plugin-source.js';
import { PLUGIN_SOURCE, findCatalogPlugin, mapMarketplace } from './plugin-catalog.js';
import SNAPSHOT from './plugin-marketplace-snapshot.js';

export const MARKETPLACE_LIMITS = Object.freeze({
  directoryBytes: 2 * 1024 * 1024,
  directoryTimeoutMs: 15000,
  cacheMs: 6 * 60 * 60 * 1000,
  retryMs: 5 * 60 * 1000,
  treeBytes: 4 * 1024 * 1024,
  treeCacheSeconds: 7 * 24 * 60 * 60,
  storageTimeoutMs: 1500,
  fileBytes: 200 * 1024,
  totalBytes: 1024 * 1024,
  files: 60,
  fileTimeoutMs: 12000,
});

const OFFICIAL_REPO = Object.freeze({ owner: 'anthropics', repo: 'claude-plugins-official', ref: 'main' });

let directory = { at: 0, entries: [], live: false, error: '' };
const trees = new Map();
const built = new Map();

// A GitHub token raises the file list limit from 60 to 5,000 requests an hour. SYNTH uses the
// connected GitHub App user token first, then GITHUB_TOKEN from the server environment.
export function githubToken(value = process.env.GITHUB_TOKEN) {
  const token = String(value || '').trim();
  return /^[A-Za-z0-9_-]{20,500}$/.test(token) ? token : '';
}

const treeKey = (repoKey) => `synth:plugin:tree:${createHash('sha256').update(repoKey).digest('hex').slice(0, 40)}`;

async function readStoredTree(key) {
  try { return await getTemp(key, { timeoutMs: MARKETPLACE_LIMITS.storageTimeoutMs }); }
  catch { return null; }
}

async function storeTree(key, value) {
  try { await putTemp(key, value, MARKETPLACE_LIMITS.treeCacheSeconds, { timeoutMs: MARKETPLACE_LIMITS.storageTimeoutMs }); }
  catch { /* the install still works without the saved copy */ }
}

// The GitHub repository, ref and folder that hold one plugin, or null when it is not on GitHub.
export function githubTarget(entry = {}) {
  const source = entry?.source || {};
  const path = String(source.path || '').replace(/^\.?\//, '').replace(/\/+$/, '');
  if (source.kind === 'path' || (!source.url && path)) {
    return { ...OFFICIAL_REPO, path };
  }
  const match = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/.exec(String(source.url || ''));
  if (!match) return null;
  return { owner: match[1], repo: match[2], ref: String(source.sha || source.ref || 'main'), path };
}

// The files of one plugin that SYNTH can use, as paths inside the plugin folder.
export function pluginFilesFromTree(tree = [], basePath = '') {
  const prefix = basePath ? `${String(basePath).replace(/^\.?\//, '').replace(/\/+$/, '')}/` : '';
  const found = new Map();
  for (const node of (Array.isArray(tree) ? tree : [])) {
    if (!node || node.type !== 'blob' || !node.path) continue;
    const full = String(node.path);
    if (prefix && !full.startsWith(prefix)) continue;
    const rel = full.slice(prefix.length);
    if (!rel) continue;
    if (rel === 'plugin.json' || rel === '.claude-plugin/plugin.json') found.set('plugin.json', { full, rel: 'plugin.json' });
    else if (/^skills\/.+\/SKILL\.md$/i.test(rel)) found.set(rel, { full, rel });
    else if (/^commands\/.+\.md$/i.test(rel)) found.set(rel, { full, rel });
    else if (rel === 'hooks.json' || rel === 'hooks/hooks.json') found.set('hooks.json', { full, rel: 'hooks.json' });
    else if (rel === '.mcp.json' || rel === 'mcp.json') found.set('mcp.json', { full, rel: 'mcp.json' });
  }
  const order = (rel) => (rel === 'plugin.json' ? 0 : rel.startsWith('skills/') ? 1 : rel.startsWith('commands/') ? 2 : 3);
  return [...found.values()].sort((a, b) => order(a.rel) - order(b.rel) || a.rel.localeCompare(b.rel)).slice(0, MARKETPLACE_LIMITS.files);
}

// The directory: the live file first, the saved copy when the site cannot be read.
export async function loadMarketplace({ force = false, now = Date.now(), fetch = safeFetch } = {}) {
  if (!force && directory.entries.length && now - directory.at < MARKETPLACE_LIMITS.cacheMs) {
    return { ...directory, ok: true };
  }
  try {
    const result = await fetch(PLUGIN_SOURCE.url, {
      method: 'GET',
      headers: { accept: 'application/json', 'user-agent': 'SYNTH plugin directory' },
      timeoutMs: MARKETPLACE_LIMITS.directoryTimeoutMs,
      maxBytes: MARKETPLACE_LIMITS.directoryBytes,
    });
    if (!result?.ok) throw new Error('status');
    const entries = mapMarketplace(JSON.parse(result.text));
    if (!entries.length) throw new Error('empty');
    directory = { at: now, entries, live: true, error: '' };
    return { ...directory, ok: true };
  } catch {
    const entries = directory.entries.length ? directory.entries : mapMarketplace({ plugins: SNAPSHOT });
    directory = {
      at: now - MARKETPLACE_LIMITS.cacheMs + MARKETPLACE_LIMITS.retryMs,
      entries,
      live: false,
      error: 'The plugin directory could not be read just now. This is the last saved copy.',
    };
    return { ...directory, ok: true };
  }
}

const rawUrl = (target, path) => `https://raw.githubusercontent.com/${target.owner}/${target.repo}/${target.ref}/${path.split('/').map(encodeURIComponent).join('/')}`;

// The file list of one repository. It is kept in memory and in shared storage, so a rate limit or
// a server restart does not stop an install. A saved list is used when GitHub refuses a new one.
async function treeFor(target, fetch, token, now = Date.now()) {
  const repoKey = `${target.owner}/${target.repo}@${target.ref}`;
  const key = treeKey(repoKey);
  let saved = trees.get(repoKey) || null;
  if (saved && now - saved.at < MARKETPLACE_LIMITS.cacheMs) return { ok: true, tree: saved.tree, saved: false };
  if (!saved) {
    const stored = await readStoredTree(key);
    if (stored && Array.isArray(stored.tree) && stored.tree.length) {
      saved = { at: Number(stored.at) || 0, tree: stored.tree };
      trees.set(repoKey, saved);
      if (now - saved.at < MARKETPLACE_LIMITS.cacheMs) return { ok: true, tree: saved.tree, saved: false };
    }
  }
  const auth = githubToken(token);
  let status = 0;
  try {
    const result = await fetch(`https://api.github.com/repos/${target.owner}/${target.repo}/git/trees/${encodeURIComponent(target.ref)}?recursive=1`, {
      method: 'GET',
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'SYNTH plugin directory',
        ...(auth ? { authorization: `Bearer ${auth}` } : {}),
      },
      timeoutMs: MARKETPLACE_LIMITS.directoryTimeoutMs,
      maxBytes: MARKETPLACE_LIMITS.treeBytes,
    });
    status = Number(result?.status) || 0;
    if (!result?.ok) throw new Error('status');
    const parsed = JSON.parse(result.text);
    const tree = Array.isArray(parsed?.tree) ? parsed.tree : [];
    trees.set(repoKey, { at: now, tree });
    await storeTree(key, { at: now, tree });
    return { ok: true, tree, saved: false };
  } catch {
    // A saved list still lets the install finish when GitHub pauses requests.
    if (saved && saved.tree.length) return { ok: true, tree: saved.tree, saved: true };
    const limited = status === 403 || status === 429;
    return {
      ok: false,
      tree: [],
      error: limited
        ? 'GitHub paused file list requests for a short time. Add GITHUB_TOKEN on the server, or connect GitHub in Settings, then try again in a minute.'
        : 'The plugin files could not be read from GitHub just now. Try again in a minute.',
    };
  }
}

// A real .mcp.json lists its servers as an object keyed by name. SYNTH stores a list, so the
// file is turned into that shape before it is read.
function mcpFileFor(text) {
  try {
    const parsed = JSON.parse(String(text || ''));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return text;
    if (Array.isArray(parsed.servers)) return text;
    const map = parsed.mcpServers && typeof parsed.mcpServers === 'object' && !Array.isArray(parsed.mcpServers) ? parsed.mcpServers : parsed;
    const servers = Object.entries(map)
      .filter(([, value]) => value && typeof value === 'object' && !Array.isArray(value))
      .map(([name, value]) => ({ name, url: String(value.url || ''), auth: String(value.auth || 'none') }))
      .filter((server) => server.url);
    return servers.length ? JSON.stringify({ servers }) : text;
  } catch { return text; }
}

// A real SKILL.md often has a description longer than SYNTH keeps. The text is shortened at a
// word boundary so the skill is still added, and the instructions are kept as they are.
function skillFileFor(text) {
  let source = String(text || '').replace(/\r\n/g, '\n');
  if (source.length > 22000) source = source.slice(0, 22000);
  const lines = source.split('\n');
  if (lines[0]?.trim() !== '---') return source;
  const end = lines.slice(1).findIndex((line) => line.trim() === '---');
  if (end < 0) return source;
  for (let index = 1; index <= end; index += 1) {
    const line = lines[index];
    const colon = line.indexOf(':');
    if (colon < 0 || line.slice(0, colon).trim().toLowerCase() !== 'description') continue;
    const value = line.slice(colon + 1).trim();
    if (value.length > 200) lines[index] = `description: ${value.slice(0, 197).replace(/\s+\S*$/, '')}…`;
  }
  return lines.join('\n');
}

const manifestFor = (entry) => ({
  name: entry.name,
  displayName: entry.displayName || entry.name,
  version: /^\d+\.\d+\.\d+$/.test(entry.version || '') ? entry.version : '1.0.0',
  description: entry.description || '',
  author: { name: entry.author || 'Community' },
  license: 'MIT',
  keywords: [...(entry.tags || [])],
  defaultEnabled: true,
  dependencies: [],
  components: {},
  userConfig: [],
});

// Read one plugin from its real source and turn it into a data-only install.
export async function readMarketplacePlugin(entry, { fetch = safeFetch, now = Date.now(), token = '' } = {}) {
  if (!entry?.name) return { ok: false, status: 400, error: 'That plugin is not in the directory.' };
  const cached = built.get(entry.name);
  if (cached && now - cached.at < MARKETPLACE_LIMITS.cacheMs) return cached.result;

  const target = githubTarget(entry);
  if (!target) return { ok: false, status: 400, error: 'This plugin is not hosted on GitHub, so SYNTH cannot read its files.' };

  const tree = await treeFor(target, fetch, token, now);
  if (!tree.ok) return { ok: false, status: 502, error: tree.error };
  const wanted = pluginFilesFromTree(tree.tree, target.path);
  if (!wanted.length) {
    return { ok: false, status: 400, error: 'This plugin has no skill or command files. It needs its own connector, so add it in Connections instead.', needsConnection: true };
  }

  const files = [];
  let total = 0;
  for (const item of wanted) {
    if (total >= MARKETPLACE_LIMITS.totalBytes) break;
    try {
      const result = await fetch(rawUrl(target, item.full), {
        method: 'GET',
        headers: { accept: 'text/plain' },
        timeoutMs: MARKETPLACE_LIMITS.fileTimeoutMs,
        maxBytes: MARKETPLACE_LIMITS.fileBytes,
      });
      if (!result?.ok) continue;
      total += result.bytes || 0;
      const data = item.rel === 'mcp.json' ? mcpFileFor(result.text)
        : /SKILL\.md$/i.test(item.rel) ? skillFileFor(result.text)
        : result.text;
      files.push({ path: item.rel, data });
    } catch { /* one unreadable file does not stop the plugin */ }
  }
  if (!files.length) return { ok: false, status: 502, error: 'The plugin files could not be read just now. Try again in a minute.' };

  let parsed = pluginFromFiles(files, { sourceUrl: entry.homepage });
  if (!parsed.ok) {
    // A manifest that does not pass the SYNTH rules is replaced by the directory facts.
    const patched = files.filter((file) => file.path !== 'plugin.json');
    patched.unshift({ path: 'plugin.json', data: JSON.stringify(manifestFor(entry)) });
    parsed = pluginFromFiles(patched, { sourceUrl: entry.homepage });
  }
  if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };

  const components = parsed.components || {};
  const skills = Array.isArray(components.skills) ? components.skills : [];
  const commands = Array.isArray(components.commands) ? components.commands : [];
  const hooks = components.hooks && typeof components.hooks === 'object' ? Object.keys(components.hooks).length : 0;
  if (!skills.length && !commands.length && !hooks) {
    const servers = Array.isArray(components.mcpServers) ? components.mcpServers.length : 0;
    return {
      ok: false,
      status: 400,
      needsConnection: servers > 0,
      error: servers > 0
        ? 'This plugin needs its own connector. Add the connection in Connections, then use it from a request.'
        : 'This plugin has no skill or command files to add.',
    };
  }

  const result = { ok: true, status: 200, manifest: parsed.manifest, components, warnings: parsed.warnings || [] };
  built.set(entry.name, { at: now, result });
  return result;
}

// Install input for one directory entry, ready for the plugin store.
export async function marketplaceInstallInput(name, options = {}) {
  const { entries } = await loadMarketplace(options);
  const entry = findCatalogPlugin(entries, name);
  if (!entry) return { ok: false, status: 404, error: 'That plugin is not in the directory.' };
  const read = await readMarketplacePlugin(entry, options);
  if (!read.ok) return read;
  return { ok: true, entry, manifest: read.manifest, components: read.components, warnings: read.warnings };
}
