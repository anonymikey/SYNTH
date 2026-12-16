import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { updates, validateUpdates } from '../app/dev-updates/data.js';
import {
  CURATED, BANNER_STORAGE_KEY, LEGACY_DISMISSED_RELEASE,
  latestPublishedRelease, releaseBanner, bannerActions,
  dismissedReleases, withDismissed,
} from '../lib/release-banner.js';

const bannerSource = readFileSync(new URL('../components/CapabilityBanner.js', import.meta.url), 'utf8');
const workspacePage = readFileSync(new URL('../app/app/WorkspaceClient.js', import.meta.url), 'utf8');
const published = updates.filter((u) => u.published);

test('the banner announces the newest published Dev Update, not a fixed release', () => {
  assert.equal(validateUpdates().valid, true);
  assert.equal(latestPublishedRelease().slug, published[0].slug);
  for (const entry of published) {
    const banner = releaseBanner(entry);
    assert.equal(banner.slug, entry.slug);
    assert.ok(banner.title.length > 0 && banner.description.length > 0, entry.slug + ' needs banner copy');
    assert.ok(banner.features.length > 0, entry.slug + ' needs at least one highlight');
    assert.equal(banner.notes, '/dev-updates/' + entry.slug);
  }
});

test('a new Dev Update moves the banner forward without a code change', () => {
  const newest = {
    slug: 'a-brand-new-release',
    date: '2027-01-02',
    title: 'Newest release title',
    summary: 'Newest release summary.',
    tags: ['New', 'Workspace'],
    status: 'shipped',
    published: true,
  };
  const list = [newest, ...updates];
  const banner = releaseBanner(latestPublishedRelease(list));
  assert.equal(banner.slug, 'a-brand-new-release');
  assert.equal(banner.curated, false);
  assert.equal(banner.title, 'Newest release title');
  assert.equal(banner.description, 'Newest release summary.');
  assert.deepEqual(banner.features.map((f) => f.text), ['New', 'Workspace']);
  assert.equal(banner.note, null);
  assert.equal(banner.cta.href, '/app');
});

test('drafts and coming-next entries are never announced', () => {
  const list = [
    { slug: 'draft-release', date: '2027-03-01', title: 'Draft', summary: 'Draft.', tags: ['Draft'], status: 'draft', published: false },
    { slug: 'coming-release', date: '2027-02-01', title: 'Coming', summary: 'Coming.', tags: ['Next'], status: 'coming-next', published: false },
    ...updates,
  ];
  assert.equal(latestPublishedRelease(list).slug, published[0].slug);
  assert.equal(latestPublishedRelease([]), null);
  assert.equal(releaseBanner(null), null);
});

test('curated copy only covers published releases and uses icons the banner renders', () => {
  const publishedSlugs = new Set(published.map((u) => u.slug));
  for (const [slug, curated] of Object.entries(CURATED)) {
    assert.ok(publishedSlugs.has(slug), slug + ' is curated but not a published update');
    const entry = updates.find((u) => u.slug === slug);
    assert.equal(releaseBanner(entry).curated, true, slug + ' should use its curated copy');
    assert.equal(curated.notes, '/dev-updates/' + slug);
    if (curated.cta.panel) assert.equal(curated.cta.href, '/app?tab=build&panel=' + curated.cta.panel);
    assert.ok(curated.features.length >= 2, slug + ' needs at least two highlights');
    for (const feature of curated.features) {
      assert.match(bannerSource, new RegExp('\\b' + feature.icon + '\\b'), slug + ' uses an icon the banner does not import');
    }
  }
});

test('banner copy keeps the release boundaries and hides service names', () => {
  const copy = JSON.stringify(CURATED);
  assert.match(copy, /Read-only tools, only when you approve/);
  assert.match(copy, /Private and loopback addresses are refused/);
  assert.match(copy, /WCAG AA/);
  assert.match(copy, /Only the skill that matches your request is loaded/);
  assert.match(copy, /Editing pauses during a build/);
  assert.match(copy, /Python, Rust, Go, C\+\+ and Node\.js backend/);
  assert.match(copy, /does not compile or run them/);
  for (const hidden of [/Cloudflare/i, /Workers AI/i, /OpenRouter/i, /\bSPARK\b/i, /APInex/i, /apinex\.bond/i, /\badmin(?:istrator)?s?\b/i, /Llama|Qwen|DeepSeek|Mistral|Gemma/i]) {
    assert.doesNotMatch(copy, hidden);
  }
});

test('each surface gets an action that reaches the release', () => {
  const banner = releaseBanner(latestPublishedRelease());
  const landing = bannerActions(banner, 'landing');
  assert.deepEqual(landing.map((a) => a.href), [banner.cta.href, banner.notes]);
  assert.equal(landing[0].primary, true);
  assert.deepEqual(bannerActions(banner, 'assistant'), landing);
  const builder = bannerActions(banner, 'builder');
  assert.equal(builder[0].primary, true);
  assert.equal(builder[0].href, banner.notes);
  assert.equal(builder[1].href, '/app?tab=chat');
  const devUpdates = bannerActions(banner, 'updates');
  assert.equal(devUpdates[0].primary, true);
  assert.equal(devUpdates[0].href, banner.notes);
  assert.equal(devUpdates[1].href, banner.cta.href);
  assert.deepEqual(bannerActions(null, 'landing'), []);
  for (const action of [...landing, ...builder, ...devUpdates]) assert.match(action.href, /^\//);
});

test('a dismissed release stays hidden, and the next release is announced again', () => {
  assert.equal(BANNER_STORAGE_KEY, 'synth-capabilities-banner-v2');
  assert.deepEqual(dismissedReleases(null), []);
  assert.deepEqual(dismissedReleases('1'), [LEGACY_DISMISSED_RELEASE]);
  const once = withDismissed(null, 'connections');
  assert.deepEqual(dismissedReleases(once), ['connections']);
  assert.deepEqual(dismissedReleases(withDismissed(once, 'connections')), ['connections']);
  assert.deepEqual(dismissedReleases(withDismissed(once, 'skills')), ['connections', 'skills']);
  const older = withDismissed(withDismissed('1', 'connections'), 'design-systems');
  assert.deepEqual(dismissedReleases(older), [LEGACY_DISMISSED_RELEASE, 'connections', 'design-systems']);
  assert.deepEqual(dismissedReleases('not json'), []);
  assert.deepEqual(dismissedReleases('{"dismissed":"connections"}'), []);
});

test('the banner component reads Dev Updates and dismisses per release', () => {
  assert.match(bannerSource, /latestPublishedRelease\(\)/);
  assert.match(bannerSource, /releaseBanner\(/);
  assert.match(bannerSource, /bannerActions\(content, variant\)/);
  assert.match(bannerSource, /withDismissed\(localStorage\.getItem\(BANNER_STORAGE_KEY\), content\.slug\)/);
  assert.match(bannerSource, /dismissedReleases\(localStorage\.getItem\(BANNER_STORAGE_KEY\)\)/);
  for (const variant of ['landing', 'assistant', 'builder', 'updates']) assert.match(bannerSource, new RegExp(variant + ": '"));
  assert.match(bannerSource, /aria-label="Latest SYNTH release announcement"/);
  assert.doesNotMatch(bannerSource, /SYNTHCODE · NEW PROJECT MODES/);
});

test('a release action opens its panel in place inside the workspace', () => {
  assert.match(bannerSource, /window\.dispatchEvent\(new CustomEvent\('synth:open-panel', \{ detail: \{ panel: action\.panel \} \}\)\)/);
  assert.match(bannerSource, /window\.location\.pathname !== '\/app'/);
  assert.match(workspacePage, /addEventListener\('synth:open-panel'/);
  assert.match(workspacePage, /panel = p\.get\('panel'\)/);
  assert.match(workspacePage, /new CustomEvent\('synth:open-panel', \{ detail: \{ panel \} \}\)/);
});
