// SSRF-safe fetch and zip extraction for a plugin source.
// A plugin may be installed from a link that points at plugin.json or at a .zip bundle.
// Every fetch reuses lib/ssrf.js: https on port 443, a public address only, pinned DNS, a
// bounded size and a bounded time. Nothing is written to disk, and every entry path is
// checked, so a bundle cannot touch the filesystem or reach another host.
// Pure data, no JSX, so plain Node tests can import it (see test/plugin-source.test.js).
import { inflateRawSync } from 'node:zlib';
import { SsrfError, safeFetch } from './ssrf.js';
import { PLUGIN_AUTH, PLUGIN_HOOK_ACTIONS, PLUGIN_HOOK_EVENTS, parsePluginManifest } from './plugin-manifest.js';
import { parseSkillFile } from './skills.js';

export const PLUGIN_SOURCE_LIMITS = Object.freeze({
  bytes: 5 * 1024 * 1024,
  entries: 400,
  fileBytes: 256 * 1024,
  totalBytes: 5 * 1024 * 1024,
  pathLength: 200,
  depth: 8,
  timeoutMs: 15000,
  redirects: 3,
  skillBytes: 20000,
  commandBytes: 8000,
  commands: 40,
  skills: 50,
  servers: 10,
  hooks: 40,
  hookText: 500,
});

const one = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

// A relative path with no escape, no drive letter and no control byte. Anything else is refused
// instead of being cleaned up, so a bundle can never point outside its own folder.
export function safeEntryPath(raw) {
  const text = String(raw ?? '').replace(/\\/g, '/').trim();
  if (!text || text.length > PLUGIN_SOURCE_LIMITS.pathLength) return '';
  if (text.startsWith('/') || /^[a-z]:/i.test(text) || /[\u0000-\u001f\u007f]/.test(text)) return '';
  const parts = text.split('/');
  if (parts.length > PLUGIN_SOURCE_LIMITS.depth + 2) return '';
  for (const part of parts) {
    if (!part || part === '.' || part === '..') return '';
  }
  return text;
}

const U16 = (buffer, offset) => buffer.readUInt16LE(offset);
const U32 = (buffer, offset) => buffer.readUInt32LE(offset);

export function isZip(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length >= 4
    && buffer[0] === 0x50 && buffer[1] === 0x4b
    && ((buffer[2] === 3 && buffer[3] === 4) || (buffer[2] === 5 && buffer[3] === 6));
}

// Read a zip archive into memory. Only stored and deflated entries are accepted; the index,
// each entry header, the unpacked size and the path are all checked before an entry is kept.
export function readZip(buffer) {
  const fail = (error) => ({ ok: false, entries: [], error });
  if (!isZip(buffer)) return fail('The file is not a zip archive.');

  let eocd = -1;
  const stop = Math.max(0, buffer.length - 66000);
  for (let at = buffer.length - 22; at >= stop; at -= 1) {
    if (U32(buffer, at) === 0x06054b50) { eocd = at; break; }
  }
  if (eocd < 0) return fail('The zip archive has no index.');

  const count = U16(buffer, eocd + 10);
  const dirSize = U32(buffer, eocd + 12);
  const dirOffset = U32(buffer, eocd + 16);
  if (!count) return fail('The zip archive is empty.');
  if (count > PLUGIN_SOURCE_LIMITS.entries) return fail(`A plugin can hold ${PLUGIN_SOURCE_LIMITS.entries} files at most.`);
  if (dirOffset + dirSize > buffer.length || dirOffset + dirSize < dirOffset) return fail('The zip archive index is out of range.');

  const entries = [];
  let at = dirOffset;
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    if (at + 46 > buffer.length || U32(buffer, at) !== 0x02014b50) return fail('The zip archive index is damaged.');
    const flags = U16(buffer, at + 8);
    const method = U16(buffer, at + 10);
    const compressed = U32(buffer, at + 20);
    const declared = U32(buffer, at + 24);
    const nameLength = U16(buffer, at + 28);
    const extraLength = U16(buffer, at + 30);
    const commentLength = U16(buffer, at + 32);
    const localOffset = U32(buffer, at + 42);
    const nameEnd = at + 46 + nameLength;
    if (nameEnd > buffer.length) return fail('The zip archive index is damaged.');
    const rawName = buffer.toString('utf8', at + 46, nameEnd);
    at = nameEnd + extraLength + commentLength;

    if (rawName.endsWith('/')) continue; // a folder, not a file
    if (flags & 0x1) return fail('Encrypted zip entries are not supported.');
    if (method !== 0 && method !== 8) return fail('Only stored and deflated zip entries are supported.');
    if (declared > PLUGIN_SOURCE_LIMITS.fileBytes) return fail('One file in the bundle is too large.');
    const path = safeEntryPath(rawName);
    if (!path) return fail('The zip archive contains an unsafe path.');

    if (localOffset + 30 > buffer.length || U32(buffer, localOffset) !== 0x04034b50) return fail('A zip entry is damaged.');
    const dataStart = localOffset + 30 + U16(buffer, localOffset + 26) + U16(buffer, localOffset + 28);
    if (dataStart + compressed > buffer.length) return fail('A zip entry is out of range.');
    const slice = buffer.subarray(dataStart, dataStart + compressed);

    let data;
    if (method === 0) data = Buffer.from(slice);
    else {
      try { data = inflateRawSync(slice, { maxOutputLength: PLUGIN_SOURCE_LIMITS.fileBytes }); }
      catch { return fail('A zip entry could not be decompressed, or it expands too far.'); }
    }
    total += data.length;
    if (total > PLUGIN_SOURCE_LIMITS.totalBytes) return fail('The plugin is too large once unpacked.');
    entries.push({ path, size: data.length, data });
  }
  if (!entries.length) return fail('The zip archive has no files.');
  return { ok: true, entries, error: '' };
}

// A bundle usually keeps everything under one top folder. Find it so paths below are simple.
function rootPrefix(files) {
  if (files.some((file) => file.path === 'plugin.json')) return '';
  const nested = files.filter((file) => /^[^/]+\/plugin\.json$/.test(file.path));
  if (nested.length === 1) return `${nested[0].path.split('/')[0]}/`;
  const roots = new Set(files.map((file) => file.path.split('/')[0]));
  if (roots.size === 1 && files.every((file) => file.path.includes('/'))) return `${[...roots][0]}/`;
  return '';
}

const cleanPath = (value) => safeEntryPath(String(value ?? '').replace(/^\.?\//, '').replace(/\/+$/, ''));

function listUnder(files, dir) {
  if (!dir) return [];
  const prefix = `${dir}/`;
  return [...files.entries()]
    .filter(([path]) => path.startsWith(prefix))
    .map(([path, data]) => ({ path, data }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

function commandDescription(text) {
  const source = String(text || '').replace(/\r\n/g, '\n').trim();
  if (source.startsWith('---')) {
    const lines = source.split('\n');
    const end = lines.slice(1).findIndex((line) => line.trim() === '---');
    if (end >= 0) {
      const found = lines.slice(1, end + 1).find((line) => /^description\s*:/i.test(line.trim()));
      if (found) return one(found.slice(found.indexOf(':') + 1));
    }
  }
  return one(source.split('\n').find((line) => line.trim() && !line.trim().startsWith('#') && !line.trim().startsWith('---')) || '');
}

function normalizeHooks(raw, warnings) {
  const hooks = {};
  let count = 0;
  const add = (event, hook) => {
    if (!PLUGIN_HOOK_EVENTS.includes(event)) return;
    const action = one(hook?.action);
    if (!hook || typeof hook !== 'object' || !PLUGIN_HOOK_ACTIONS.includes(action)) return;
    if (count >= PLUGIN_SOURCE_LIMITS.hooks) return;
    const entry = { action };
    for (const key of ['text', 'message', 'reason', 'value']) {
      const value = one(hook[key]).slice(0, PLUGIN_SOURCE_LIMITS.hookText);
      if (value) entry[key] = value;
    }
    (hooks[event] ||= []).push(entry);
    count += 1;
  };
  if (Array.isArray(raw)) for (const hook of raw) add(one(hook?.event), hook);
  else if (raw && typeof raw === 'object') {
    for (const [event, list] of Object.entries(raw)) {
      for (const hook of (Array.isArray(list) ? list : [list])) add(event, hook);
    }
  } else if (raw != null) warnings.push('The hooks entry is not a list or an object, so it was skipped.');
  return { hooks, count };
}

function normalizeServers(raw, warnings) {
  if (raw == null) return [];
  const list = Array.isArray(raw) ? raw : [];
  const out = [];
  for (const entry of list) {
    if (out.length >= PLUGIN_SOURCE_LIMITS.servers) break;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) { warnings.push('One MCP server entry was skipped: it is not an object.'); continue; }
    const name = one(entry.name).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    let url = '';
    try {
      const parsed = new URL(one(entry.url));
      if (parsed.protocol === 'https:') url = parsed.href;
    } catch { url = ''; }
    if (!name || !url) { warnings.push('One MCP server entry was skipped: it needs a name and an https address.'); continue; }
    out.push({
      name,
      url,
      auth: PLUGIN_AUTH.includes(entry.auth) ? entry.auth : 'none',
      scopes: (Array.isArray(entry.scopes) ? entry.scopes : []).map(one).filter(Boolean).slice(0, 20),
      allowedTools: (Array.isArray(entry.allowedTools) ? entry.allowedTools : []).map(one).filter(Boolean).slice(0, 50),
      ...(entry.configKey ? { configKey: one(entry.configKey).toUpperCase().slice(0, 40) } : {}),
    });
  }
  return out;
}

// Turn extracted files into a manifest plus the stored component shape.
// Components are data only: skill text, command bodies, hook actions and remote MCP entries.
export function pluginFromFiles(entries = [], { sourceUrl = '' } = {}) {
  const files = (Array.isArray(entries) ? entries : [])
    .map((entry) => ({
      path: safeEntryPath(entry?.path),
      data: Buffer.isBuffer(entry?.data) ? entry.data : Buffer.from(String(entry?.data ?? ''), 'utf8'),
    }))
    .filter((entry) => entry.path);
  if (!files.length) return { ok: false, status: 400, error: 'The plugin bundle has no readable files.' };

  const prefix = rootPrefix(files);
  const relative = new Map();
  for (const file of files) {
    if (prefix && !file.path.startsWith(prefix)) continue;
    const path = file.path.slice(prefix.length);
    if (!safeEntryPath(path)) continue;
    relative.set(path, file.data);
  }
  if (!relative.size) return { ok: false, status: 400, error: 'The plugin bundle has no files under its top folder.' };

  const warnings = [];
  const folderName = prefix ? prefix.slice(0, -1) : '';
  const manifestFile = relative.get('plugin.json');
  let manifest;
  if (manifestFile) {
    const text = manifestFile.toString('utf8');
    if (text.length > 64 * 1024) return { ok: false, status: 400, error: 'The manifest is larger than 64 KB.' };
    const parsed = parsePluginManifest(text, folderName ? { folderName } : {});
    if (!parsed.ok) return { ok: false, status: 400, error: parsed.errors.join(' ') };
    manifest = parsed.manifest;
  } else {
    if (!folderName) return { ok: false, status: 400, error: 'The bundle needs a plugin.json file or one top folder named after the plugin.' };
    const parsed = parsePluginManifest({ name: folderName }, { folderName });
    if (!parsed.ok) return { ok: false, status: 400, error: `Add a plugin.json file. ${parsed.errors.join(' ')}` };
    manifest = parsed.manifest;
    warnings.push('No plugin.json was found, so the plugin uses the default manifest from its folder name.');
  }

  const declared = manifest.components || {};
  const dirFor = (key, fallback) => {
    const value = declared[key];
    if (typeof value === 'string') return cleanPath(value);
    return fallback;
  };

  // Skills: one SKILL.md per folder, read as reference text only.
  const skills = [];
  const skillsTarget = dirFor('skills', 'skills');
  const skillFiles = typeof declared.skills === 'string' && /\.md$/i.test(declared.skills)
    ? [{ path: skillsTarget, data: relative.get(skillsTarget) }].filter((file) => file.data)
    : listUnder(relative, skillsTarget).filter((file) => /(^|\/)skill\.md$/i.test(file.path));
  for (const file of skillFiles) {
    if (skills.length >= PLUGIN_SOURCE_LIMITS.skills) { warnings.push(`Only the first ${PLUGIN_SOURCE_LIMITS.skills} skills were added.`); break; }
    if (file.data.length > PLUGIN_SOURCE_LIMITS.skillBytes) { warnings.push(`${file.path} is too large and was skipped.`); continue; }
    const parsed = parseSkillFile(file.data.toString('utf8'));
    if (!parsed.ok) { warnings.push(`${file.path} was skipped: ${parsed.error}`); continue; }
    skills.push({
      id: '',
      name: parsed.skill.name,
      description: parsed.skill.description,
      instructions: parsed.skill.instructions,
      scope: 'plugin',
      enabled: true,
      needsReview: false,
      version: parsed.skill.version,
      createdAt: 0,
      updatedAt: 0,
    });
  }

  // Commands: one markdown file per command; the file name is the command name.
  const commands = [];
  const commandsTarget = dirFor('commands', 'commands');
  for (const file of listUnder(relative, commandsTarget).filter((item) => /\.md$/i.test(item.path))) {
    if (commands.length >= PLUGIN_SOURCE_LIMITS.commands) { warnings.push(`Only the first ${PLUGIN_SOURCE_LIMITS.commands} commands were added.`); break; }
    if (file.data.length > PLUGIN_SOURCE_LIMITS.commandBytes) { warnings.push(`${file.path} is too large and was skipped.`); continue; }
    const name = file.path.slice(commandsTarget.length + 1).replace(/\.md$/i, '').replace(/\//g, '-').toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(name)) { warnings.push(`The command file ${file.path} needs a lowercase name.`); continue; }
    const text = file.data.toString('utf8').replace(/\r\n/g, '\n').trim();
    if (!text) { warnings.push(`${file.path} is empty and was skipped.`); continue; }
    commands.push({ name, description: commandDescription(text).slice(0, 160), body: text.slice(0, PLUGIN_SOURCE_LIMITS.commandBytes) });
  }

  // Hooks: a fixed action set, from hooks.json or the manifest itself.
  let hooksRaw = null;
  if (Array.isArray(declared.hooks)) hooksRaw = declared.hooks;
  else {
    const hooksPath = typeof declared.hooks === 'string' ? cleanPath(declared.hooks) : 'hooks.json';
    const hooksFile = relative.get(hooksPath);
    if (hooksFile) {
      if (hooksFile.length > PLUGIN_SOURCE_LIMITS.fileBytes) warnings.push('hooks.json is too large and was skipped.');
      else {
        try { hooksRaw = JSON.parse(hooksFile.toString('utf8')); }
        catch { warnings.push('hooks.json is not valid JSON, so no hooks were added.'); }
      }
    }
  }
  const { hooks, count: hookCount } = normalizeHooks(hooksRaw, warnings);

  // MCP servers: remote addresses only, and never a private one.
  let serversRaw = null;
  if (Array.isArray(declared.mcpServers)) serversRaw = declared.mcpServers;
  else {
    const mcpPath = typeof declared.mcpServers === 'string' ? cleanPath(declared.mcpServers) : 'mcp.json';
    const mcpFile = relative.get(mcpPath);
    if (mcpFile) {
      if (mcpFile.length > PLUGIN_SOURCE_LIMITS.fileBytes) warnings.push('mcp.json is too large and was skipped.');
      else {
        try {
          const parsed = JSON.parse(mcpFile.toString('utf8'));
          serversRaw = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.servers) ? parsed.servers : null);
          if (!serversRaw) warnings.push('mcp.json needs a list of servers.');
        } catch { warnings.push('mcp.json is not valid JSON, so no servers were added.'); }
      }
    }
  }
  const mcpServers = normalizeServers(serversRaw, warnings);

  if ([...relative.keys()].some((path) => /^agents\//.test(path))) {
    warnings.push('Agent files are not used yet. Add them as commands instead.');
  }

  return {
    ok: true,
    status: 200,
    error: '',
    sourceUrl,
    folderName,
    manifest,
    components: { skills, commands, agents: [], hooks, mcpServers },
    counts: { skills: skills.length, commands: commands.length, hooks: hookCount, servers: mcpServers.length },
    warnings,
  };
}

// A blocked request gets a sentence about plugin links, not about connections.
const SOURCE_MESSAGES = Object.freeze({
  url: 'That plugin link is not valid.',
  scheme: 'A plugin link must use https.',
  port: 'A plugin link must use port 443.',
  credentials: 'A plugin link must not contain a user name or password.',
  host: 'A plugin link must point to a public server, not a local name.',
  address: 'That plugin address is not allowed. Use a normal host name.',
  dns: 'The plugin address could not be found.',
  timeout: 'The plugin server took too long to answer.',
  size: 'The plugin file is too large.',
  redirect: 'The plugin server redirected too many times or to a bad address.',
  network: 'The plugin server could not be reached.',
});

function sourceError(error) {
  return SOURCE_MESSAGES[error.reason] || 'A plugin link cannot point at a private or reserved address.';
}

// Fetch one plugin source and read it. A private or reserved address is refused before any
// request is sent, and a redirect is checked again at every hop.
export async function fetchPluginSource(rawUrl, {
  lookup,
  send,
  timeoutMs = PLUGIN_SOURCE_LIMITS.timeoutMs,
  maxBytes = PLUGIN_SOURCE_LIMITS.bytes,
} = {}) {
  const address = String(rawUrl || '').trim();
  if (!address) return { ok: false, status: 400, error: 'Enter a plugin address that starts with https://.' };

  let result;
  try {
    result = await safeFetch(address, {
      method: 'GET',
      headers: { accept: 'application/json, application/zip, application/octet-stream' },
      timeoutMs,
      maxBytes,
      maxRedirects: PLUGIN_SOURCE_LIMITS.redirects,
      binary: true,
      lookup,
      send,
    });
  } catch (error) {
    if (error instanceof SsrfError) return { ok: false, status: error.status || 400, error: sourceError(error) };
    return { ok: false, status: 502, error: 'The plugin address could not be reached.' };
  }
  if (!result.ok) return { ok: false, status: 400, error: `The plugin address answered with status ${result.status}. Check the link.` };

  const buffer = Buffer.isBuffer(result.buffer) ? result.buffer : Buffer.from(String(result.text || ''), 'utf8');
  if (!buffer.length) return { ok: false, status: 400, error: 'The plugin address returned an empty file.' };
  if (buffer.length > maxBytes) return { ok: false, status: 400, error: 'The plugin file is too large.' };

  if (isZip(buffer)) {
    const zip = readZip(buffer);
    if (!zip.ok) return { ok: false, status: 400, error: zip.error };
    const parsed = pluginFromFiles(zip.entries, { sourceUrl: result.url });
    if (!parsed.ok) return parsed;
    return { ...parsed, kind: 'zip', url: result.url, bytes: buffer.length };
  }

  if (buffer.length > PLUGIN_SOURCE_LIMITS.fileBytes) return { ok: false, status: 400, error: 'The manifest is too large.' };
  let raw;
  try { raw = JSON.parse(buffer.toString('utf8')); }
  catch { return { ok: false, status: 400, error: 'The address did not return a plugin.json file or a .zip bundle.' }; }
  const parsed = parsePluginManifest(raw);
  if (!parsed.ok) return { ok: false, status: 400, error: parsed.errors.join(' ') };

  return {
    ok: true,
    status: 200,
    error: '',
    kind: 'manifest',
    url: result.url,
    bytes: buffer.length,
    sourceUrl: result.url,
    folderName: '',
    manifest: parsed.manifest,
    components: { skills: [], commands: [], agents: [], hooks: {}, mcpServers: [] },
    counts: { skills: 0, commands: 0, hooks: 0, servers: 0 },
    warnings: ['This manifest declares no bundled files. Add skills, commands, hooks or MCP servers after install.'],
  };
}
