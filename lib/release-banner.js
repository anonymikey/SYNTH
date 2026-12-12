// Release banner: one shared source of truth for the announcement shown on the
// landing page, SYNTH ASSISTANT, SYNTHCODE and Dev Updates.
//
// The banner is driven by app/dev-updates/data.js. The newest published, shipped
// update is announced everywhere. Copy lives here, one curated entry per release
// slug; a release without an entry still gets an honest banner from its own
// title, summary and tags.
//
// Keep this module free of JSX so it can be tested in Node.
import { updates } from '../app/dev-updates/data.js';

export const BANNER_STORAGE_KEY = 'synth-capabilities-banner-v2';
// The old banner stored "1" when it was dismissed. That flag only covers the
// multi-language release, so later releases still appear once.
export const LEGACY_DISMISSED_RELEASE = 'synthcode-multilanguage-projects';

// Curated announcement copy. Each entry must match the entry of the same slug in
// app/dev-updates/data.js: same boundary, same claims, no service names.
export const CURATED = {
  connections: {
    eyebrow: 'SYNTH CONNECT · OWNER-APPROVED MCP',
    title: 'Read-only tools, only when you approve.',
    description: 'SYNTH Connect adds owner-approved MCP servers. You approve the first call with OAuth and PKCE, and every later call is logged.',
    features: [
      { icon: 'Plug', text: 'Consent before the first call' },
      { icon: 'Lock', text: 'Tokens encrypted at rest' },
      { icon: 'Activity', text: 'Audit log for every call' },
      { icon: 'Globe', text: 'Private addresses blocked' },
    ],
    note: 'Connections are read-only. Private and loopback addresses are refused, and a kill switch turns a connection off at once.',
    cta: { label: 'Open Connections', href: '/app?tab=build&panel=connections', panel: 'connections' },
    notes: '/dev-updates/connections',
  },
  'design-systems': {
    eyebrow: 'DESIGN SYSTEMS · CHECKED TOKENS',
    title: 'One design system for every build.',
    description: 'Set colour, type, spacing and radius once. SYNTH checks every token and tests each pair for WCAG AA contrast in light and dark.',
    features: [
      { icon: 'Palette', text: 'Colour and type tokens' },
      { icon: 'Check', text: 'WCAG AA contrast check' },
      { icon: 'Layers', text: 'Used in every build' },
    ],
    note: 'A design system is data, not code. CSS comes only from the checked values.',
    cta: { label: 'Open Design systems', href: '/app?tab=build&panel=designs', panel: 'designs' },
    notes: '/dev-updates/design-systems',
  },
  skills: {
    eyebrow: 'SKILLS · INSTRUCTION-ONLY GUIDANCE',
    title: 'Teach SYNTHCODE how your team works.',
    description: 'Write or import a SKILL.md file with your own instructions. Only the skill that matches your request is loaded.',
    features: [
      { icon: 'BookOpen', text: 'Create, edit and export SKILL.md' },
      { icon: 'Search', text: 'Only the matching skill loads' },
      { icon: 'Lock', text: 'Imports start disabled' },
    ],
    note: 'Skills are text only. They cannot change system rules or approve an action.',
    cta: { label: 'Open Skills', href: '/app?tab=build&panel=skills', panel: 'skills' },
    notes: '/dev-updates/skills',
  },
  'preview-self-check': {
    eyebrow: 'PREVIEW · SELF-CHECK AND SAFE REPAIR',
    title: 'Keep the last good preview.',
    description: 'The preview probe reports runtime problems while you work. Editing pauses during a build, so a blank frame never replaces your last good page.',
    features: [
      { icon: 'Monitor', text: 'Runtime probe on the preview' },
      { icon: 'Pause', text: 'Editing paused in builds' },
      { icon: 'Refresh', text: 'Stale drafts caught' },
    ],
    note: 'A conflict keeps the last good version. Next steps follow the open file and your last request.',
    cta: { label: 'Open SYNTHCODE', href: '/app?tab=build' },
    notes: '/dev-updates/preview-self-check',
  },
  'synthcode-multilanguage-projects': {
    eyebrow: 'SYNTHCODE · NEW PROJECT MODES',
    title: 'More than browser projects.',
    description: 'From SYNTH ASSISTANT, open SYNTHCODE to preview Web and TypeScript projects or export Python, Rust, Go, C++ and Node.js backend source.',
    features: [
      { icon: 'Build', text: 'Browser preview: Web + TypeScript*' },
      { icon: 'Flask', text: 'Source exports: Python, Rust, Go, C++' },
      { icon: 'Globe', text: 'Node.js backend starters' },
    ],
    note: '*Python, Rust, Go, C++, and Node.js backend modes export source files only; SYNTHCODE does not compile or run them.',
    cta: { label: 'Open SYNTHCODE', href: '/app?tab=build' },
    notes: '/dev-updates/synthcode-multilanguage-projects',
  },
  'animated-workspace-composer-prompts': {
    eyebrow: 'WORKSPACE · EXPRESSIVE PROMPTS',
    title: 'Prompt ideas that follow the moment.',
    description: 'Empty composers cycle through short, context-aware suggestions in SYNTH ASSISTANT and SYNTHCODE.',
    features: [
      { icon: 'Sparkles', text: 'Suggestions follow the task' },
      { icon: 'Settings', text: 'Focus restores the static hint' },
      { icon: 'Pause', text: 'Honours reduced motion' },
    ],
    note: 'The animated text is a placeholder. It never changes or sends what you type.',
    cta: { label: 'Open SYNTH', href: '/app' },
    notes: '/dev-updates/animated-workspace-composer-prompts',
  },
  'personalized-antigravity-and-polished-web-projects': {
    eyebrow: 'WORKSPACE · PERSONALIZATION AND POLISH',
    title: 'A more personal workspace.',
    description: 'Choose the Antigravity background, while new SYNTHCODE web projects start as complete, styled and responsive pages.',
    features: [
      { icon: 'Sparkles', text: 'Antigravity background' },
      { icon: 'Palette', text: 'Choice saved on this device' },
      { icon: 'Check', text: 'Styled, responsive pages' },
    ],
    note: 'The background respects reduced motion and pauses when the page is hidden. The static backdrop remains if WebGL2 is unavailable.',
    cta: { label: 'Open SYNTH', href: '/app' },
    notes: '/dev-updates/personalized-antigravity-and-polished-web-projects',
  },
};

// Newest published, shipped update. The data file is newest first.
export function latestPublishedRelease(list = updates) {
  return list.find((u) => u.published && u.status === 'shipped' && u.date) || null;
}

// Banner content for one update: curated copy when it exists, otherwise a plain
// banner built from the update itself.
export function releaseBanner(entry) {
  if (!entry) return null;
  const curated = CURATED[entry.slug] || null;
  const tags = Array.isArray(entry.tags) ? entry.tags : [];
  return {
    slug: entry.slug,
    date: entry.date,
    eyebrow: curated ? curated.eyebrow : 'LATEST SYNTH RELEASE',
    title: curated ? curated.title : entry.title,
    description: curated ? curated.description : entry.summary,
    features: curated ? curated.features : tags.slice(0, 3).map((tag) => ({ icon: 'Layers', text: tag })),
    note: curated ? curated.note : null,
    cta: curated ? curated.cta : { label: 'Open SYNTH', href: '/app' },
    notes: curated ? curated.notes : '/dev-updates/' + entry.slug,
    curated: Boolean(curated),
  };
}

// Actions depend on where the banner is shown, not on the release.
export function bannerActions(banner, variant = 'landing') {
  if (!banner) return [];
  const notes = { label: 'Read the release notes', href: banner.notes };
  if (variant === 'updates') return [{ ...notes, primary: true }, banner.cta];
  if (variant === 'builder') return [{ ...notes, primary: true }, { label: 'Ask SYNTH ASSISTANT', href: '/app?tab=chat' }];
  return [{ ...banner.cta, primary: true }, notes];
}

// Dismissals are kept per release, so the next release is announced again.
export function dismissedReleases(raw) {
  if (!raw) return [];
  if (raw === '1') return [LEGACY_DISMISSED_RELEASE];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed && parsed.dismissed) ? parsed.dismissed.filter((slug) => typeof slug === 'string') : [];
  } catch {
    return [];
  }
}

export function withDismissed(raw, slug) {
  const list = dismissedReleases(raw);
  if (slug && !list.includes(slug)) list.push(slug);
  return JSON.stringify({ dismissed: list });
}
