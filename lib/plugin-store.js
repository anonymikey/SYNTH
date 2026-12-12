// Server-side plugin storage. The browser never holds authority over a plugin.
// Upstash Redis through lib/db.js when configured, in-memory for local dev and tests.
// Each plugin is its own field in the scope hash, so two installs cannot overwrite each other.
// Components (skills, commands, agents, hooks, MCP entries) live in a separate key per plugin,
// and userConfig values live in another key, so they can be removed cleanly on uninstall.
import { claimTemp, getTemp, delTemp, hashDelField, hashGetAllJSON, hashPutVersioned, putTemp, releaseTemp } from './db.js';
import { openToken, sealToken, tokensReady } from './token-vault.js';
import { parsePluginManifest } from './plugin-manifest.js';
import { withLock } from './scope-lock.js';

const TTL = 365 * 24 * 60 * 60;
const LIMIT = 50;
const clean = (owner) => String(owner || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

export function pluginKey(scope, owner) {
  const label = scope === 'workspace' ? 'workspace' : 'user';
  return `plugins:${label}:${clean(owner) || 'unknown'}`;
}

export const pluginNameKey = (scope, owner, name) => `${pluginKey(scope, owner)}:name:${String(name || '')}`;
export const pluginComponentsKey = (pluginId) => `plugin-components:${String(pluginId || '')}`;
export const pluginConfigKey = (pluginId) => `plugin-config:${String(pluginId || '')}`;

const conflict = (name) => ({
  ok: false,
  status: 409,
  error: `A plugin named “${name}” is already installed in this scope. Choose another name.`,
});

export async function listPlugins(scope, owner) {
  const rows = await hashGetAllJSON(pluginKey(scope, owner));
  return Object.values(rows)
    .sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || '')));
}

export async function getPlugin(name, { scope = 'personal', owner } = {}) {
  const rows = await hashGetAllJSON(pluginKey(scope, owner));
  return rows[String(name || '')] || null;
}

export async function getPluginComponents(pluginId) {
  return (await getTemp(pluginComponentsKey(pluginId))) ?? null;
}

export async function getPluginConfig(pluginId) {
  const raw = await getTemp(pluginConfigKey(pluginId));
  if (raw == null) return null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && typeof raw.sealed === 'string') {
    const opened = openToken(raw.sealed, { userId: '', connectionId: String(pluginId || '') });
    if (!opened) return null;
    try { return JSON.parse(opened); } catch { return null; }
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  return null;
}

export async function setPluginConfig(pluginId, config, { scope = 'personal', owner } = {}) {
  const value = (config && typeof config === 'object' && !Array.isArray(config)) ? config : {};
  const json = JSON.stringify(value);
  let stored = value;
  if (tokensReady()) {
    const sealed = sealToken(json, { userId: '', connectionId: String(pluginId || '') });
    if (sealed) stored = { sealed };
  }
  await putTemp(pluginConfigKey(pluginId), stored, TTL);
  return { ok: true };
}

// Install one plugin. `input` may carry a parsed manifest result, a raw manifest, or both
// a manifest and separate components/config payloads.
export async function installPlugin(input = {}, { scope = 'personal', owner } = {}) {
  const rawInput = input && typeof input === 'object' && !Array.isArray(input) ? input : {};

  // Resolve the manifest.
  let manifestResult = null;
  if (rawInput.manifest && typeof rawInput.manifest === 'object' && rawInput.manifest.ok === true && rawInput.manifest.manifest) {
    manifestResult = rawInput.manifest;
  } else {
    const rawManifest = rawInput.manifest !== undefined ? rawInput.manifest : rawInput;
    const folderName = rawInput.folderName;
    manifestResult = parsePluginManifest(rawManifest, folderName ? { folderName } : {});
  }
  if (!manifestResult || !manifestResult.ok) {
    const errors = (manifestResult && Array.isArray(manifestResult.errors)) ? manifestResult.errors : [];
    return { ok: false, status: 400, error: errors.length ? errors.join(' ') : 'The plugin manifest is not valid.' };
  }
  const manifest = manifestResult.manifest;
  const name = manifest.name;

  // Dependencies must already be installed in this scope.
  if (Array.isArray(manifest.dependencies) && manifest.dependencies.length) {
    const installed = await listPlugins(scope, owner);
    const names = new Set(installed.map((plugin) => plugin.name));
    const missing = manifest.dependencies.filter((dep) => !names.has(dep));
    if (missing.length) {
      return { ok: false, status: 400, error: `Missing dependencies: ${missing.join(', ')}.` };
    }
  }

  const components = (rawInput.components && typeof rawInput.components === 'object' && !Array.isArray(rawInput.components))
    ? rawInput.components : {};
  const config = (rawInput.config && typeof rawInput.config === 'object' && !Array.isArray(rawInput.config))
    ? rawInput.config : {};
  const enabled = rawInput.enabled === undefined ? manifest.defaultEnabled === true : rawInput.enabled === true;

  return withLock(pluginKey(scope, owner), async () => {
    const list = await listPlugins(scope, owner);
    const existing = list.find((plugin) => plugin.name === name);
    if (!existing && list.length >= LIMIT) {
      return { ok: false, status: 409, error: `You can keep ${LIMIT} plugins in one scope. Remove one first.` };
    }

    // Reserve the name before the write.
    const claimed = await claimTemp(pluginNameKey(scope, owner, name), name, TTL);
    if (!claimed) {
      const holder = await getTemp(pluginNameKey(scope, owner, name));
      if (holder !== name) return conflict(name);
    }

    const expected = existing ? (Number(existing.revision) || 0) : 0;
    const revision = expected + 1;
    const now = Date.now();
    const record = {
      id: name,
      name,
      displayName: manifest.displayName,
      pluginVersion: manifest.version,
      description: manifest.description,
      author: manifest.author,
      license: manifest.license,
      keywords: [...manifest.keywords],
      defaultEnabled: manifest.defaultEnabled,
      dependencies: [...manifest.dependencies],
      components: manifest.components,
      userConfig: manifest.userConfig.map((entry) => ({ ...entry })),
      enabled,
      revision,
      version: revision,
      installedAt: existing ? (existing.installedAt || now) : now,
      updatedAt: now,
      scope: scope === 'workspace' ? 'workspace' : 'personal',
    };

    // Write components and config first so a record write failure can clean them up.
    await putTemp(pluginComponentsKey(name), components, TTL);
    await setPluginConfig(name, config);

    const written = await hashPutVersioned(pluginKey(scope, owner), name, expected, record);
    if (!written) {
      await delTemp(pluginComponentsKey(name)).catch(() => {});
      await delTemp(pluginConfigKey(name)).catch(() => {});
      if (!existing) await releaseTemp(pluginNameKey(scope, owner, name), name).catch(() => false);
      return { ok: false, status: 409, conflict: true, error: 'This plugin changed since you opened it. Reload the list and try again.' };
    }
    return { ok: true, plugin: record };
  });
}

export async function uninstallPlugin(name, { scope = 'personal', owner } = {}) {
  const target = String(name || '').trim();
  if (!target) return { ok: false, status: 400, error: 'The plugin name is required.' };
  return withLock(pluginKey(scope, owner), async () => {
    const list = await listPlugins(scope, owner);
    const found = list.find((plugin) => plugin.name === target);
    if (!found) return { ok: false, status: 404, error: 'That plugin was not found.' };
    await hashDelField(pluginKey(scope, owner), target);
    await delTemp(pluginComponentsKey(target)).catch(() => {});
    await delTemp(pluginConfigKey(target)).catch(() => {});
    await releaseTemp(pluginNameKey(scope, owner, target), target).catch(() => false);
    return { ok: true, uninstalled: target };
  });
}

async function setEnabled(name, enabled, { scope = 'personal', owner } = {}) {
  const target = String(name || '').trim();
  if (!target) return { ok: false, status: 400, error: 'The plugin name is required.' };
  return withLock(pluginKey(scope, owner), async () => {
    const list = await listPlugins(scope, owner);
    const found = list.find((plugin) => plugin.name === target);
    if (!found) return { ok: false, status: 404, error: 'That plugin was not found.' };
    const expected = Number(found.revision) || 0;
    const updated = { ...found, enabled, revision: expected + 1, version: expected + 1, updatedAt: Date.now() };
    const written = await hashPutVersioned(pluginKey(scope, owner), target, expected, updated);
    if (!written) {
      return { ok: false, status: 409, conflict: true, error: 'This plugin changed since you opened it. Reload the list and try again.' };
    }
    return { ok: true, plugin: updated };
  });
}

export const enablePlugin = (name, options = {}) => setEnabled(name, true, options);
export const disablePlugin = (name, options = {}) => setEnabled(name, false, options);
