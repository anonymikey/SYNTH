import test from 'node:test';
import assert from 'node:assert/strict';
import { detectImageRequest, detectImageEdit, editPrompt, imageCaption, imageKind } from '../lib/image-intent.js';

test('plain-language image requests are recognised and reduced to a clean prompt', () => {
  const cases = [
    ['Create an image of a neon fox logo', 'a neon fox logo'],
    ['draw me a cat wearing sunglasses', 'a cat wearing sunglasses'],
    ['Can you make a poster for a coffee shop called Ember?', 'a poster for a coffee shop called Ember'],
    ['/image a red fox in the snow', 'a red fox in the snow'],
    ['/imagine a calm lake at sunrise', 'a calm lake at sunrise'],
    ['picture of a lighthouse at dusk', 'a lighthouse at dusk'],
    ['I want a picture of a cat', 'a cat'],
    ['I would love a picture of a red panda', 'a red panda'],
    ['Design a minimal logo for a synth company', 'a minimal logo for a synth company'],
    ['Make me an image of a futuristic city at night', 'a futuristic city at night'],
    ['Take a photo of a dog on the beach', 'a dog on the beach'],
    ['Make me a wallpaper of a synthwave city', 'a wallpaper of a synthwave city'],
    ['Generate a logo', 'a logo'],
  ];
  for (const [message, prompt] of cases) {
    assert.deepEqual(detectImageRequest(message), { prompt }, message);
  }
});

test('questions, code work and image reading never turn into an unwanted generation', () => {
  const cases = [
    'What is in this image?',
    'How do I create a logo?',
    'Explain how image models work',
    'Create an image upload component in React',
    'Build an image gallery with CSS grid',
    'Can you generate images?',
    'Generate an illustration',
    'Describe this image I shared',
    'Write a cover letter',
    'Make it a poster',
    'Draw',
    'Explain neural networks simply',
    'Help me debug this Python function',
    '',
  ];
  for (const message of cases) assert.equal(detectImageRequest(message), null, message);
});

test('short follow-ups are treated as edits of the previous image', () => {
  assert.deepEqual(detectImageEdit('make the sky purple'), { change: 'make the sky purple' });
  assert.deepEqual(detectImageEdit('add falling snow'), { change: 'add falling snow' });
  assert.deepEqual(detectImageEdit('Can you make it brighter?'), { change: 'make it brighter' });
  assert.deepEqual(detectImageEdit('remove the background please'), { change: 'remove the background' });
  assert.deepEqual(detectImageEdit('more detail'), { change: 'more detail' });
  assert.equal(detectImageEdit('Make a logo for my bakery'), null, 'a new subject is a new image, not an edit');
  assert.equal(detectImageEdit('what colour is it?'), null);
  assert.equal(detectImageEdit('Explain the difference between the two'), null);
});

test('edit prompts keep the original description and stay inside the image route limit', () => {
  assert.equal(editPrompt('a fox in a forest', 'make it snow'), 'a fox in a forest. Change: make it snow');
  const long = 'a'.repeat(2600);
  const combined = editPrompt(long, 'add falling snow');
  assert.ok(combined.length <= 2000);
  assert.match(combined, /Change: add falling snow$/);
});

test('captions reply with the subject, kind and the available next actions', () => {
  const created = imageCaption('a neon fox logo for SYNTH');
  assert.match(created, /^Here's the logo I made from your description/);
  assert.match(created, /a neon fox logo for SYNTH/);
  assert.match(created, /\*\*Edit\*\*/);
  assert.match(created, /\*\*Regenerate\*\*/);
  assert.match(created, /Describe the change in the message box/);

  const edited = imageCaption('a neon fox logo. Change: make it blue', { action: 'edit', change: 'make it blue' });
  assert.match(edited, /^Here's the updated logo with your change/);
  assert.match(edited, /make it blue/);

  const again = imageCaption('a misty forest scene', { action: 'regenerate' });
  assert.match(again, /^Here's a new take on your scene/);
  assert.notEqual(again, created);

  assert.equal(imageKind('a bold logo for a coffee brand'), 'logo');
  assert.equal(imageKind('a poster for a jazz night'), 'poster');
  assert.equal(imageKind('portrait of a violinist'), 'portrait');
  assert.equal(imageKind('a mountain landscape at dawn'), 'scene');
  assert.equal(imageKind('a soft watercolour illustration of a fox'), 'illustration');
  assert.equal(imageKind('something calm'), 'image');
});

test('markdown characters in the prompt cannot break the reply', () => {
  const caption = imageCaption('a **bold** [logo](x) with `ticks`');
  assert.match(caption, /a bold logo\(x\) with ticks/);
});
