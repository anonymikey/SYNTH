// The plugin directory shown in the Plugins panel.
// The list is the real Claude plugin directory: SYNTH reads the official marketplace file and
// keeps a copy of it, so the panel shows the same plugins, authors, versions and links as the
// real site. Nothing here runs: a plugin is data only, and an install reads its text files.
// Pure data, no JSX and no network, so plain Node tests can import it.
import { CONNECTOR_ICONS } from './connector-icons.js';

export const PLUGIN_TABS = Object.freeze(['All', 'Connectors', 'Skills']);

// The real directory. The site is for people; the file is the same list in a form SYNTH can read.
export const PLUGIN_SOURCE = Object.freeze({
  name: 'claude-plugins-official',
  label: 'Claude plugin directory',
  site: 'https://claude.com/marketplace/plugins',
  url: 'https://raw.githubusercontent.com/anthropics/claude-plugins-official/main/.claude-plugin/marketplace.json',
  repo: 'anthropics/claude-plugins-official',
});

export const PLUGIN_SECTIONS = Object.freeze([
  Object.freeze({ id: 'featured', title: 'Featured' }),
  Object.freeze({ id: 'anthropic', title: 'Anthropic plugins' }),
  Object.freeze({ id: 'community', title: 'Community plugins' }),
]);

// A short, hand-picked row at the top. Every name here is a real entry in the directory.
export const FEATURED_PLUGINS = Object.freeze([
  'frontend-design', 'superpowers', 'code-review', 'github', 'notion', 'figma',
  'stripe', 'linear', 'slack', 'vercel', 'supabase', 'sentry',
]);

// Brand marks come from the local icon set, so a plugin shows its real logo with no network call.
const ICON_ALIASES = Object.freeze({
  googledrive: 'googledrive',
  googlecalendar: 'googlecalendar',
  googlemaps: 'googlemaps',
  booking: 'bookingdotcom',
  bookingcom: 'bookingdotcom',
  'booking-com': 'bookingdotcom',
  githubapp: 'github',
  gitlabcom: 'gitlab',
});

const TILE_COLORS = Object.freeze(['#7c3aed', '#0e7490', '#b45309', '#4338ca', '#0f766e', '#be123c', '#1d4ed8', '#4d7c0f']);

const clean = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');

// A code host says where a plugin is stored, not which brand it belongs to.
const CODE_HOSTS = new Set(['github.com', 'gitlab.com', 'bitbucket.org', 'raw.githubusercontent.com']);
const hostLabel = (value) => {
  try {
    const host = new URL(String(value || '')).hostname.toLowerCase().replace(/^www\./, '');
    if (CODE_HOSTS.has(host)) return '';
    return host.split('.')[0].replace(/[^a-z0-9]/g, '');
  } catch { return ''; }
};

// The real brand mark for one plugin, when the directory entry names a brand SYNTH already draws.
export function iconKeyFor(entry = {}) {
  const raw = String(entry.name || '').toLowerCase();
  const name = slug(entry.name);
  const author = slug(entry.author);
  const host = hostLabel(entry.homepage);
  for (const candidate of [name, author, host]) {
    if (!candidate) continue;
    const alias = ICON_ALIASES[candidate];
    if (alias && CONNECTOR_ICONS[alias]) return alias;
    if (CONNECTOR_ICONS[candidate]) return candidate;
  }
  // A plugin name may carry a suffix, such as notion-research or github-actions.
  for (const key of Object.keys(CONNECTOR_ICONS)) {
    if (raw.startsWith(`${key}-`)) return key;
  }
  return '';
}

const tileFor = (name) => {
  const text = String(name || '?').replace(/[^A-Za-z0-9]+/g, ' ').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';
  let sum = 0;
  for (const char of String(name || '')) sum = (sum + char.charCodeAt(0)) % 997;
  return { text, color: TILE_COLORS[sum % TILE_COLORS.length] };
};

const text = (value, limit) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, limit);

// One entry of the real directory, in the shape the panel uses.
export function mapMarketplaceEntry(raw = {}) {
  const name = text(raw.name, 80).toLowerCase();
  if (!name) return null;
  const source = raw.source && typeof raw.source === 'object' ? raw.source : { source: 'path', path: String(raw.source || '') };
  const author = text(raw.author?.name || raw.author || '', 80);
  const entry = {
    name,
    displayName: text(raw.displayName || name, 80),
    description: text(raw.description, 600),
    author: author || 'Community',
    category: text(raw.category, 40).toLowerCase(),
    homepage: text(raw.homepage, 300),
    version: text(raw.version, 40),
    tags: (Array.isArray(raw.tags) ? raw.tags : []).map((tag) => text(tag, 40)).filter(Boolean).slice(0, 8),
    source: {
      kind: text(source.source || 'path', 20),
      url: text(source.url, 300),
      path: text(source.path, 200).replace(/^\.?\//, '').replace(/\/+$/, ''),
      ref: text(source.ref, 120),
      sha: text(source.sha, 60),
    },
  };
  entry.connector = iconKeyFor(entry);
  entry.icon = tileFor(entry.displayName || name);
  entry.featured = FEATURED_PLUGINS.includes(name);
  entry.section = entry.featured ? 'featured' : (slug(entry.author) === 'anthropic' ? 'anthropic' : 'community');
  return entry;
}

// The whole directory, sorted by name, with no duplicate.
export function mapMarketplace(json) {
  const list = Array.isArray(json?.plugins) ? json.plugins : [];
  const seen = new Set();
  const entries = [];
  for (const raw of list) {
    const entry = mapMarketplaceEntry(raw);
    if (!entry || seen.has(entry.name)) continue;
    seen.add(entry.name);
    entries.push(entry);
  }
  return entries.sort((a, b) => a.name.localeCompare(b.name));
}

// The directory for one tab and one search text. The query looks at the name, the description,
// the author, the category and the tags.
export function pluginsFor(entries = [], { tab = 'All', query = '' } = {}) {
  const chosen = PLUGIN_TABS.includes(tab) ? tab : 'All';
  const words = clean(query).split(' ').filter(Boolean);
  return (Array.isArray(entries) ? entries : []).filter((item) => {
    if (chosen === 'Connectors' && !item.connector) return false;
    if (chosen === 'Skills' && item.connector) return false;
    if (!words.length) return true;
    const haystack = clean(`${item.name} ${item.displayName} ${item.description} ${item.author} ${item.category} ${item.tags.join(' ')}`);
    return words.every((word) => haystack.includes(word));
  });
}

export const findCatalogPlugin = (entries, name) => (Array.isArray(entries) ? entries : [])
  .find((item) => item.name === String(name || '')) || null;

// The page for one plugin on the real site.
export const marketplacePage = (name) => `${PLUGIN_SOURCE.site}/${encodeURIComponent(String(name || ''))}`;
