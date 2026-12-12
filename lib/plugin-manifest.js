// Plugin manifest parsing and validation.
// A plugin is data only: a manifest plus its component files. SYNTH never runs plugin
// code, so this module only reads, normalises and validates the manifest shape.
// Pure data, no JSX, so plain Node tests can import it (see test/plugin-manifest.test.js).

export const PLUGIN_LIMITS = Object.freeze({
  name: 60,
  nameMin: 3,
  displayName: 80,
  description: 500,
  license: 60,
  keyword: 40,
  keywords: 20,
  dependencies: 20,
  path: 200,
  userConfig: 20,
  configKey: 40,
  configLabel: 80,
  manifestBytes: 64 * 1024,
});

export const PLUGIN_AUTH = Object.freeze(['none', 'oauth', 'apiKey']);
export const PLUGIN_SCOPES = Object.freeze(['personal', 'workspace', 'plugin']);
export const PLUGIN_HOOK_EVENTS = Object.freeze([
  'beforeToolCall',
  'afterToolCall',
  'beforeSend',
  'afterResponse',
]);
export const PLUGIN_HOOK_ACTIONS = Object.freeze([
  'addContext',
  'requireConfirmation',
  'log',
  'block',
]);
export const PLUGIN_COMPONENT_KEYS = Object.freeze([
  'skills',
  'commands',
  'agents',
  'hooks',
  'mcpServers',
]);

const NAME_RE = /^[a-z0-9][a-z0-9-]*[a-z0-9]$/;
const ENV_KEY_RE = /^[A-Z][A-Z0-9_]{2,39}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

const one = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

export function isValidPluginName(value) {
  const text = one(value);
  if (text.length < PLUGIN_LIMITS.nameMin || text.length > PLUGIN_LIMITS.name) return false;
  if (text.includes('--')) return false;
  return NAME_RE.test(text);
}

export function isValidSemver(value) {
  return SEMVER_RE.test(one(value));
}

export function normalizeAuthor(value) {
  if (value == null || value === '') return { name: '', url: '' };
  if (typeof value === 'string') return { name: one(value), url: '' };
  if (typeof value !== 'object' || Array.isArray(value)) return null;
  const name = one(value.name);
  const url = one(value.url);
  if (url && !/^https:\/\//i.test(url)) return null;
  return { name, url };
}

export function normalizeUserConfigEntry(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, error: 'A userConfig entry must be an object.' };
  const key = one(value.key).toUpperCase();
  if (!ENV_KEY_RE.test(key)) return { ok: false, error: 'userConfig key must be an env-style name such as API_TOKEN.' };
  const label = one(value.label) || key;
  if (label.length > PLUGIN_LIMITS.configLabel) return { ok: false, error: 'userConfig label is too long.' };
  return {
    ok: true,
    entry: {
      key,
      label,
      secret: value.secret === true,
      required: value.required === true,
    },
  };
}

function normalizeStringList(value, { max, itemMax, label }) {
  let input = value;
  if (typeof input === 'string' && input.includes(',')) input = input.split(',');
  const raw = Array.isArray(input) ? input : (input == null ? [] : [input]);
  const out = [];
  for (const item of raw) {
    const text = one(item);
    if (!text) continue;
    if (text.length > itemMax) return { ok: false, error: `${label} “${text.slice(0, 40)}” is too long.` };
    if (!out.includes(text)) out.push(text);
    if (out.length > max) return { ok: false, error: `Keep ${label} to ${max} at most.` };
  }
  return { ok: true, list: out };
}

function normalizeComponents(value) {
  const raw = (value && typeof value === 'object' && !Array.isArray(value)) ? value : {};
  const out = {};
  for (const key of PLUGIN_COMPONENT_KEYS) {
    const item = raw[key];
    if (item == null || item === '') { out[key] = null; continue; }
    if (typeof item === 'string') {
      const text = one(item);
      if (text.length > PLUGIN_LIMITS.path) out[key] = null;
      else out[key] = text || null;
      continue;
    }
    if (Array.isArray(item)) { out[key] = item.slice(); continue; }
    if (typeof item === 'object') { out[key] = { ...item }; continue; }
    out[key] = null;
  }
  return out;
}

function normalizeMcpServers(value) {
  // components.mcpServers may be a path string or an inline array of server entries.
  if (value == null || value === '') return { ok: true, value: null };
  if (typeof value === 'string') {
    const text = one(value);
    if (text.length > PLUGIN_LIMITS.path) return { ok: false, error: 'mcpServers path is too long.' };
    return { ok: true, value: text || null };
  }
  if (!Array.isArray(value)) return { ok: false, error: 'mcpServers must be a path string or an array of server entries.' };
  const out = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return { ok: false, error: 'Each MCP server entry must be an object.' };
    const name = one(entry.name);
    if (!name) return { ok: false, error: 'Each MCP server entry needs a name.' };
    const url = one(entry.url);
    const auth = PLUGIN_AUTH.includes(entry.auth) ? entry.auth : 'none';
    out.push({ name, url, auth, scopes: Array.isArray(entry.scopes) ? entry.scopes.map(one).filter(Boolean) : [], allowedTools: Array.isArray(entry.allowedTools) ? entry.allowedTools.map(one).filter(Boolean) : [] });
  }
  return { ok: true, value: out };
}

// Parse and validate one manifest. Accepts a JSON string, a parsed object, or null/empty.
// options.folderName supplies a fallback name when the manifest omits one.
export function parsePluginManifest(input, options = {}) {
  const errors = [];
  let raw = input;
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (!text) raw = {};
    else {
      if (text.length > PLUGIN_LIMITS.manifestBytes) {
        return { ok: false, manifest: null, errors: ['The manifest is larger than 64 KB.'] };
      }
      try { raw = JSON.parse(text); }
      catch (error) { return { ok: false, manifest: null, errors: [`The manifest is not valid JSON: ${error.message}`] }; }
    }
  }
  if (raw == null) raw = {};
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, manifest: null, errors: ['The manifest must be a JSON object.'] };
  }

  // Name.
  let name = one(raw.name);
  if (!name && options.folderName) name = one(options.folderName);
  if (!name) errors.push('The plugin needs a name.');
  else if (!isValidPluginName(name)) errors.push('The plugin name must be 3–60 characters of lowercase letters, numbers and dashes.');

  // Version.
  let version = one(raw.version);
  if (!version) version = '1.0.0';
  if (!isValidSemver(version)) errors.push('The version must follow semver, for example 1.0.0.');

  // Display name.
  let displayName = one(raw.displayName || raw.title);
  if (!displayName) displayName = name || 'Unnamed plugin';
  if (displayName.length > PLUGIN_LIMITS.displayName) errors.push('The display name is too long.');

  // Description.
  const description = one(raw.description);
  if (description.length > PLUGIN_LIMITS.description) errors.push('The description is too long.');

  // Author.
  const author = normalizeAuthor(raw.author);
  if (author === null) errors.push('The author must be a name string or an object with name and an https url.');

  // License.
  const license = one(raw.license);
  if (license.length > PLUGIN_LIMITS.license) errors.push('The license is too long.');

  // Keywords.
  const keywordsResult = normalizeStringList(raw.keywords, { max: PLUGIN_LIMITS.keywords, itemMax: PLUGIN_LIMITS.keyword, label: 'keywords' });
  if (!keywordsResult.ok) errors.push(keywordsResult.error);

  // Dependencies.
  const depsResult = normalizeStringList(raw.dependencies, { max: PLUGIN_LIMITS.dependencies, itemMax: PLUGIN_LIMITS.name, label: 'dependencies' });
  if (!depsResult.ok) errors.push(depsResult.error);
  const badDeps = depsResult.list.filter((dep) => !isValidPluginName(dep));
  if (badDeps.length) errors.push('Every dependency must be a valid plugin name.');

  // defaultEnabled.
  const defaultEnabled = raw.defaultEnabled === undefined ? true : raw.defaultEnabled === true;

  // Components.
  const components = normalizeComponents(raw.components);
  // Validate component paths when they are strings.
  for (const key of PLUGIN_COMPONENT_KEYS) {
    const value = components[key];
    if (typeof value === 'string' && value.length > PLUGIN_LIMITS.path) {
      errors.push(`The ${key} path is too long.`);
    }
  }
  // mcpServers may be an inline array; validate it.
  const mcpResult = normalizeMcpServers(raw.components && raw.components.mcpServers);
  if (!mcpResult.ok) errors.push(mcpResult.error);

  // userConfig.
  const userConfigRaw = Array.isArray(raw.userConfig) ? raw.userConfig : [];
  const userConfig = [];
  for (const entry of userConfigRaw) {
    const result = normalizeUserConfigEntry(entry);
    if (!result.ok) { errors.push(result.error); continue; }
    if (userConfig.some((item) => item.key === result.entry.key)) {
      errors.push(`Duplicate userConfig key ${result.entry.key}.`);
      continue;
    }
    userConfig.push(result.entry);
  }
  if (userConfig.length > PLUGIN_LIMITS.userConfig) errors.push(`Keep userConfig to ${PLUGIN_LIMITS.userConfig} entries at most.`);

  if (errors.length) return { ok: false, manifest: null, errors };

  const manifest = Object.freeze({
    name,
    displayName,
    version,
    description,
    author: author || { name: '', url: '' },
    license,
    keywords: Object.freeze(keywordsResult.list),
    defaultEnabled,
    dependencies: Object.freeze(depsResult.list),
    components: Object.freeze({
      ...components,
      mcpServers: mcpResult.value === null ? components.mcpServers : mcpResult.value,
    }),
    userConfig: Object.freeze(userConfig.map((entry) => Object.freeze(entry))),
  });

  return { ok: true, manifest, errors: [] };
}

// Build a normalized manifest from partial data without failing. Useful for the "no manifest"
// fallback and for tests. Returns null when a name cannot be derived.
export function defaultManifest(name) {
  const result = parsePluginManifest({ name: name || '' }, { folderName: name });
  return result.ok ? result.manifest : null;
}

// Manifest as a plain object (not frozen) for storage/editing.
export function manifestToObject(manifest) {
  if (!manifest) return null;
  return {
    name: manifest.name,
    displayName: manifest.displayName,
    version: manifest.version,
    description: manifest.description,
    author: { ...manifest.author },
    license: manifest.license,
    keywords: [...manifest.keywords],
    defaultEnabled: manifest.defaultEnabled,
    dependencies: [...manifest.dependencies],
    components: { ...manifest.components },
    userConfig: manifest.userConfig.map((entry) => ({ ...entry })),
  };
}
