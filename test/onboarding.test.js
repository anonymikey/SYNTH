import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const tour = read('../components/OnboardingTour.js');
const workspaceClient = read('../app/app/WorkspaceClient.js');
const personalization = read('../components/Personalization.js');
const styles = read('../app/globals.css');

test('each product has its own tour that shows once per account and can be replayed', () => {
  assert.match(tour, /const STORAGE_KEY = 'synth-onboarding-v1'/);
  assert.match(tour, /const FIRST_RUN_KEY = 'synth-first-run-seen'/);
  assert.match(tour, /const TOUR_EVENT = 'synth:start-tour'/);
  assert.match(tour, /const TOURS = \{/);
  assert.match(tour, /assistant: \{\s*mode: 'chat',\s*label: 'SYNTH Assistant',\s*steps: \[/);
  assert.match(tour, /code: \{\s*mode: 'build',\s*label: 'SYNTHCODE',\s*steps: \[/);
  assert.match(tour, /saved\[`\$\{key\}:\$\{tourId\}`\] = 1/);
  assert.match(tour, /if \(tourId === 'assistant' && saved\[key\]\) return true/);
  assert.match(tour, /const hasTourState = Object\.keys\(saved\)\.some\(\(item\) => item === key \|\| item\.startsWith\(`\$\{key\}:`\)\)/);
  assert.match(tour, /if \(!hasTourState && localStorage\.getItem\(FIRST_RUN_KEY\) === '1'\) return true/);
  assert.match(tour, /window\.addEventListener\(TOUR_EVENT, onReplay\)/);
  assert.match(tour, /const activeTourId = tab === 'build' \? 'code' : 'assistant'/);
  assert.match(tour, /if \(!open && !isSeen\(seenKey, activeTourId\)\) timer = setTimeout\(\(\) => start\(activeTourId\), 520\)/);
  assert.match(tour, /onModeChange\?\.\(TOURS\[nextId\]\.mode\)/);
  assert.match(personalization, /function replayTour\(tour\)/);
  assert.match(personalization, /window\.dispatchEvent\(new CustomEvent\('synth:start-tour', \{ detail: \{ tour \} \}\)\)/);
  assert.match(personalization, /onClick=\{\(\) => replayTour\('assistant'\)\}>Replay Assistant tour/);
  assert.match(personalization, /onClick=\{\(\) => replayTour\('code'\)\}>Replay SYNTHCODE tour/);
});

test('assistant tour has spotlight steps for the workspace, controls, composer and search', () => {
  for (const id of ['welcome', 'sidebar', 'modes', 'settings', 'composer', 'search', 'done']) {
    assert.match(tour, new RegExp(`id: '${id}'`));
  }
  assert.match(tour, /title: 'Meet SYNTH Assistant'/);
  for (const selector of ['.side .sb-actions', '.side .sb-modes', '.side .settings-launch', '.main .compose', '.top .topsearch']) {
    assert.match(tour, new RegExp(`target: '${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`));
  }
  assert.match(tour, /placement: 'right'/);
  assert.match(tour, /placement: 'below'/);
  assert.match(tour, /placement: 'left'/);
  assert.match(tour, /onSidebarChange\?\.\(Boolean\(step\.sidebar\)\)/);
});

test('SYNTHCODE tour has its own spotlight steps for the top bar, tools, composer and templates', () => {
  assert.match(tour, /title: 'Meet SYNTHCODE'/);
  assert.match(tour, /id: 'code-welcome'/);
  assert.match(tour, /id: 'code-done'/);
  for (const selector of ['.builder-workspace .builder-topbar', '.side nav[aria-label="SYNTHCODE tools"]', '.builder-workspace .compose', '.builder-workspace .bw-templates-heading']) {
    assert.match(tour, new RegExp(`target: '${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`));
  }
  assert.match(tour, /preference === 'above' \? \['above', 'below', 'right', 'left'\]/);
  assert.match(tour, /if \(room < 140\) return \{ mode: 'center' \};/);
  assert.match(tour, /return \{ mode: 'sheet', sheetTop, maxHeight: Math\.floor\(room\) \};/);
  assert.match(tour, /if \(shown && !visible && !scrollTried\) \{\s*scrollTried = true;\s*element\.scrollIntoView\(\{ block: 'center', inline: 'nearest', behavior: 'instant' \}\);/);
});

test('onboarding tours are accessible, keyboard driven, and respect reduced motion', () => {
  assert.match(tour, /role="dialog"/);
  assert.match(tour, /aria-modal="true"/);
  assert.match(tour, /aria-labelledby="onboarding-title"/);
  assert.match(tour, /aria-describedby="onboarding-body"/);
  assert.match(tour, /if \(event\.key === 'Escape'\)/);
  assert.match(tour, /if \(event\.key === 'ArrowRight'\)/);
  assert.match(tour, /if \(event\.key === 'ArrowLeft'\)/);
  assert.match(tour, /event\.key !== 'Tab'/);
  assert.match(tour, /previous\.focus\?\.\(\{ preventScroll: true \}\)/);
  assert.match(tour, /role="status" aria-live="polite">Step \{index \+ 1\} of \{steps\.length\}/);
  assert.match(tour, /aria-label="Skip tour"/);
  assert.match(styles, /html\[data-motion="reduced"\] \.onboarding-spot,html\[data-motion="reduced"\] \.onboarding-card\{transition:none!important;animation:none!important\}/);
  assert.match(styles, /@media\(prefers-reduced-motion:reduce\)\{\s*\.onboarding-spot,\.onboarding-card\{transition:none!important;animation:none!important\}/);
});

test('onboarding tours render above the workspace, follow the active mode and hide the checklist while active', () => {
  assert.match(workspaceClient, /import OnboardingTour from '\.\.\/\.\.\/components\/OnboardingTour'/);
  assert.match(workspaceClient, /const choose = useCallback\(\(k\) => \{ setTab\(k\); setDrawer\(false\); \}, \[\]\)/);
  assert.match(workspaceClient, /<OnboardingTour user=\{user\} tab=\{tab\} onSidebarChange=\{setTourSidebar\} onActiveChange=\{setTourActive\} onModeChange=\{choose\} \/>/);
  assert.match(workspaceClient, /const setTourSidebar = useCallback\(\(open\) => \{/);
  assert.match(workspaceClient, /\{!tourActive && <FirstRunChecklist onOpenSettings=\{openSettings\} \/>\}/);
  assert.match(tour, /createPortal\(/);
  assert.match(tour, /document\.body/);
  assert.match(tour, /<div className="onboarding-root" data-tour=\{tourId\}>/);
  assert.match(styles, /\.onboarding-root\{position:fixed;inset:0;z-index:180\}/);
  assert.match(styles, /\.onboarding-card\.is-center\{/);
  assert.match(styles, /\.onboarding-card\.is-sheet\{/);
  assert.match(styles, /\.onboarding-replay-group\{display:flex;flex-wrap:wrap;gap:8px\}/);
});
