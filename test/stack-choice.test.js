import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autoStack, describeChoice, isPreviewStack, namedStack, resolveStack, sourceOnlySummary, SOURCE_ONLY_LABEL, stackLabel } from '../lib/stack.js';
import { inferProjectMode, isSourceOnlyLanguage, sourceProjectEntry, sourceProjectIssue, sourceRunGuide } from '../lib/project-languages.js';

const builder = readFileSync(new URL('../components/Builder.js', import.meta.url), 'utf8');

const nextProject = {
  'package.json': JSON.stringify({ scripts: { dev: 'next dev', build: 'next build', start: 'next start' }, dependencies: { next: '15.0.0', react: '19.0.0', 'react-dom': '19.0.0' } }),
  'tsconfig.json': '{"compilerOptions":{}}',
  'app/layout.tsx': 'export default function Layout({ children }) { return <html><body>{children}</body></html>; }',
  'app/page.tsx': 'export default function Page() { return <main>Home</main>; }',
  'README.md': 'Run locally:\n\n```\nnpm install\nnpm run dev\n```',
};

test('a language the user names always wins', () => {
  assert.equal(namedStack('Build a habit tracker in Python'), 'python');
  assert.equal(namedStack('Rewrite it in Next.js'), 'next');
  assert.equal(namedStack('Use TypeScript for the timer'), 'typescript');
  assert.equal(namedStack('Build a small game with plain HTML and CSS'), 'web');
  assert.equal(resolveStack({ current: 'auto', preference: 'web', request: 'Build a CLI tool in Rust' }).stack, 'rust');
  assert.equal(resolveStack({ current: 'auto', preference: 'web', request: 'Build a CLI tool in Rust' }).source, 'request');
  assert.equal(describeChoice({ stack: 'python', source: 'request' }), 'Using Python, as you asked.');
});

test('without a named language the best fit for the request is chosen, with a reason', () => {
  const habit = resolveStack({ current: 'auto', preference: 'auto', request: 'Build a habit tracker with streaks' });
  assert.equal(habit.stack, 'web');
  assert.equal(habit.source, 'auto');
  assert.equal(describeChoice(habit), 'Chose Web: a small browser page needs no server.');
  assert.equal(autoStack('Build a full-stack notes app with accounts and a database').stack, 'next');
  assert.equal(autoStack('Build a CLI script that renames files').stack, 'python');
  assert.equal(autoStack('Build a network service with concurrent clients').stack, 'go');
  assert.equal(autoStack('Write an embedded driver for a sensor').stack, 'cpp');
  assert.equal(autoStack('Write a memory-safe performance-critical parser').stack, 'rust');
});

test('a follow-up keeps the stack in use unless the request asks to change it', () => {
  const kept = resolveStack({ current: 'next', preference: 'auto', request: 'Change the heading colour' });
  assert.equal(kept.stack, 'next');
  assert.equal(kept.kept, true);
  assert.equal(describeChoice(kept), '', 'no repeated stack line on every follow-up');
  assert.equal(resolveStack({ current: 'web', preference: 'auto', request: 'Add a CSS class to the card' }).stack, 'web', 'a plain technology word does not switch the stack');
  assert.equal(resolveStack({ current: 'web', preference: 'auto', request: 'Rewrite it in Python' }).stack, 'python');
});

test('the saved preference is used when the request does not choose', () => {
  const choice = resolveStack({ current: 'auto', preference: 'rust', request: 'Build a small tool' });
  assert.equal(choice.stack, 'rust');
  assert.equal(choice.source, 'settings');
  assert.match(describeChoice(choice), /from your Settings/);
});

test('only Web and TypeScript run in the preview; Next.js is a source-only stack', () => {
  assert.equal(isPreviewStack('web'), true);
  assert.equal(isPreviewStack('typescript'), true);
  assert.equal(isPreviewStack('next'), false);
  assert.equal(isSourceOnlyLanguage('next'), true);
  assert.equal(stackLabel('next'), 'Next.js');
  assert.equal(SOURCE_ONLY_LABEL, 'Source only — not previewed here');
  assert.match(sourceOnlySummary('next'), /does not build or run them/);
});

test('a Next.js project is valid only with its manifest, config, page and run guide', () => {
  assert.equal(sourceProjectIssue(nextProject, 'next'), '');
  assert.equal(sourceProjectEntry(nextProject, 'next'), 'app/page.tsx');
  assert.deepEqual(sourceRunGuide(nextProject, 'next'), ['npm install', 'npm run dev']);
  assert.match(sourceProjectIssue({ ...nextProject, 'package.json': JSON.stringify({ scripts: { dev: 'next dev' } }) }, 'next'), /next to the dependencies/);
  assert.match(sourceProjectIssue({ ...nextProject, 'package.json': JSON.stringify({ dependencies: { next: '15' }, scripts: {} }) }, 'next'), /dev script/);
  const { 'tsconfig.json': withoutConfig, ...noConfig } = nextProject;
  assert.match(sourceProjectIssue(noConfig, 'next'), /tsconfig\.json/);
  assert.match(sourceProjectIssue({ ...nextProject, 'README.md': 'A Next.js project.' }, 'next'), /local .* build\/run\/test command/i);
});

test('a Next.js file tree is recognised from its files so it is never previewed', () => {
  assert.equal(inferProjectMode(nextProject), 'next');
  assert.equal(inferProjectMode({ 'index.html': '<main/>', 'script.js': 'void 0;' }), 'web');
});

test('Builder uses the chosen stack, announces it in one line, and never previews Next.js', () => {
  assert.match(builder, /const stackChoice = requestedLanguage === 'auto'/);
  assert.match(builder, /resolveStack\(\{ current: 'auto', preference: languagePreference, request: text \}\)/);
  assert.match(builder, /if \(!isGitHubProject && inferProjectMode\(merged\.files\) === 'next'\) projectLanguage = 'next';/);
  assert.match(builder, /const stackLine = requestedLanguage === 'auto' \? describeChoice\(\{ stack: projectLanguage, source: stackChoice\.source === 'auto' \? 'auto' : stackChoice\.source \}\) : '';/);
  assert.match(builder, /\{last\.stackLine && <p className="lr-stack">\{last\.stackLine\}<\/p>\}/);
  assert.match(builder, /\{SOURCE_ONLY_LABEL\}/);
  assert.match(builder, /Run it locally/);
  assert.match(builder, /onClick=\{previewVersion\} disabled=\{!hasFiles \|\| busy\}>Build a browser preview</);
  assert.match(builder, /void build\('Build a browser-preview version of the main screens/);
  assert.match(builder, /const requestedLanguage = options\.language \|\| language;/);
});
