import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const chat = read('../components/Chat.js');
const progress = read('../components/ImageProgress.js');
const card = read('../components/GeneratedImage.js');
const toolbar = read('../components/ResponseToolbar.js');
const css = read('../app/globals.css');
const intent = read('../lib/image-intent.js');
const route = read('../app/api/image/route.js');

test('the Assistant composer stays one input and routes image intent itself instead of a mode switch', () => {
  assert.doesNotMatch(chat, /imageMode|setImageMode/);
  assert.doesNotMatch(chat, /modebtn/);
  assert.match(chat, /detectImageRequest\(text\)/);
  assert.match(chat, /runImage\(request\.prompt, \{ next, action: 'create' \}\)/);
  assert.match(chat, /detectImageEdit\(text\)/);
  assert.match(chat, /runImage\(editPrompt\(lastImage\.imagePrompt, edit\.change\), \{ next, action: 'edit', change: edit\.change \}\)/);
  assert.match(chat, /imageCaption\(prompt, \{ action, change \}\)/);
  assert.match(chat, /<ImageProgress prompt=\{message\.imagePrompt \|\| ''\} action=\{message\.imageAction \|\| 'create'\} \/>/);
  assert.match(chat, /<GeneratedImage src=\{message\.generatedImage\}/);
  assert.match(chat, /onEdit=\{\(change\) => editImage\(index, change\)\}/);
  assert.match(chat, /typingTexts=\{ASSISTANT_TEXT_PROMPTS\}/);
  assert.match(chat, /onPaste=\{a\.onPaste\}/);
  assert.match(chat, /Describe an image in plain words, or start with \/image, and SYNTH creates it/);
});

test('image generation shows curated staged progress while the request is running', () => {
  for (const stage of ['Reading your description', 'Composing the scene', 'Painting light and colour', 'Refining the details', 'Finishing the image']) {
    assert.ok(progress.includes(stage), `missing progress stage ${stage}`);
  }
  assert.match(progress, /Reading your change/);
  assert.match(progress, /Rereading your prompt/);
  assert.match(progress, /Still working — detailed images can take a little longer\./);
  assert.match(progress, /role="status" aria-live="polite"/);
  assert.match(progress, /aria-busy="true"/);
  assert.match(progress, /SYNTH Image Master · \{elapsed\}s elapsed/);
  assert.match(css, /\.img-progress\{/);
  assert.match(css, /\.img-skeleton::after\{[^}]*animation:imgShimmer/);
  assert.match(css, /\.img-orb\{[^}]*animation:imgOrbit/);
  assert.match(css, /@keyframes imgSweep/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.img-stage-fill\{width:100%;opacity:\.55\}/);
});

test('a finished image carries edit, share, download, full-size and more actions', () => {
  for (const label of ['Edit', 'Share', 'Download', 'Copy image', 'Copy prompt', 'Open full size']) {
    assert.match(card, new RegExp(label.replace(' ', '\\s')), `missing image action ${label}`);
  }
  assert.match(card, /onClick=\{applyEdit\} disabled=\{!draft\.trim\(\)\}/);
  assert.match(card, /onEdit\(change\)/);
  assert.match(card, /navigator\.canShare\?\.\(\{ files: \[file\] \}\)/);
  assert.match(card, /ClipboardItem/);
  assert.match(card, /role="dialog" aria-modal="true"/);
  assert.match(card, /createPortal\(/);
  assert.match(card, /scrollIntoView\(\{ block: 'nearest' \}\)/);
  assert.match(chat, /img-bub/);
  assert.match(css, /\.bub\.img-bub\{width:min\(100%,592px\)\}/);
  assert.match(card, /aria-label="Open the generated image full size"/);
  assert.match(card, /SYNTH re-renders the image with your change added to the original prompt\./);
  assert.match(card, /const CHIPS = \['Warmer light', 'Simpler background', 'More detail', 'Wider composition'\]/);
  assert.match(css, /\.gen-image\{/);
  assert.match(css, /\.gen-action\{/);
  assert.match(css, /\.gen-lightbox\{/);
});

test('image responses reuse the response toolbar for feedback and regeneration only once', () => {
  assert.match(toolbar, /showCopy = true, showShare = true/);
  assert.match(toolbar, /\{showCopy && <button[^>]*onClick=\{copyResponse\}/);
  assert.match(toolbar, /\{showShare && <button[^>]*onClick=\{shareResponse\}/);
  assert.match(chat, /showCopy=\{!message\.generatedImage\}/);
  assert.match(chat, /showShare=\{!message\.generatedImage\}/);
  assert.match(chat, /onRegenerate=\{\(\) => message\.generatedImage \? regenerateImage\(index\) : regenerateResponse\(index\)\}/);
});

test('the image route keeps its prompt cap and the intent layer folds edits inside it', () => {
  assert.match(route, /if \(prompt\.length > 2048\)/);
  assert.match(intent, /slice\(0, 2000\)/);
  assert.match(intent, /const room = Math\.max\(0, 1900 - tail\.length\)/);
});
