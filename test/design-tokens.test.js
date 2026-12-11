import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVED_FONTS,
  COMPONENT_KEYS,
  DESIGN_LIMITS,
  DESIGN_ROLES,
  SYNTH_DESIGN_SYSTEM,
  contrastRatio,
  contrastReport,
  designAudit,
  designCss,
  designFile,
  designPrompt,
  fontStack,
  isColor,
  isLength,
  isShadow,
  normalizeDesignSystem,
  parseColor,
  parseDesignFile,
  suggestForeground,
  toHex,
} from '../lib/design-tokens.js';

const base = () => ({
  name: 'ocean-blue',
  description: 'Calm blue surfaces with a warm accent for product pages.',
  colors: {
    light: {
      background: '#ffffff', surface: '#f4f7fb', text: '#101828', muted: '#4b5563',
      primary: '#0b6bcb', accent: '#0e9384', success: '#12805c', warning: '#b54708', danger: '#b42318',
    },
    dark: {
      background: '#070b12', surface: '#101724', text: '#e8eef7', muted: '#9aa7b8',
      primary: '#38bdf8', accent: '#22d3ee', success: '#34d399', warning: '#fbbf24', danger: '#f87171',
    },
  },
  type: { fontFamily: 'system', base: '16px', scale: 1.25, weights: { normal: 400, bold: 700 } },
  spacing: { unit: '4px', steps: 8 },
  radius: { sm: '6px', md: '10px', lg: '16px' },
  shadow: { sm: '0 1px 2px rgba(0,0,0,0.08)', md: '0 6px 16px rgba(0,0,0,0.12)', lg: '0 18px 40px rgba(0,0,0,0.18)' },
  components: {
    buttons: 'Primary buttons use the primary colour and the medium radius.',
    inputs: 'Inputs use the surface colour and a 1px border.',
    cards: 'Cards use the surface colour and the small shadow.',
    tables: 'Tables use the surface colour with muted header text.',
    nav: 'Navigation uses the background colour with the primary colour for the active item.',
  },
});
const system = (patch = {}) => normalizeDesignSystem({ ...base(), ...patch });

test('a design system has colours for every role, two variants, type, spacing, radius, shadow and rules', () => {
  const result = system({ name: 'Ocean Blue', scope: 'workspace' });
  assert.equal(result.ok, true);
  assert.equal(result.system.name, 'ocean-blue');
  assert.equal(result.system.scope, 'workspace');
  assert.equal(result.system.version, 1);
  for (const role of DESIGN_ROLES) {
    assert.match(result.system.colors.light[role], /^#/);
    assert.match(result.system.colors.dark[role], /^#/);
  }
  for (const key of COMPONENT_KEYS) assert.ok(result.system.components[key].length > 0);
  assert.deepEqual(Object.keys(result.system).sort(), [
    'colors', 'components', 'createdAt', 'description', 'id', 'name', 'radius', 'scope', 'shadow', 'spacing', 'type', 'updatedAt', 'version',
  ]);
});

test('the schema accepts hex, rgb and hsl colours and the allowed lengths', () => {
  for (const value of ['#fff', '#ffffff', '#0b6bcb', 'rgb(11, 107, 203)', 'rgba(0,0,0,0.5)', 'hsl(210, 40%, 20%)', 'hsla(210, 40%, 20%, 0.4)']) {
    assert.equal(isColor(value), true, value);
  }
  for (const value of ['red', 'var(--x)', '#12345', 'rgb(300,0,0)', 'rgb(1,2)']) assert.equal(isColor(value), false, value);
  for (const value of ['0', '4px', '1rem', '1.5em', '12px']) assert.equal(isLength(value), true, value);
  for (const value of ['4', '4 pt', '-4px', '4px;', 'calc(1px + 2px)']) assert.equal(isLength(value), false, value);
  assert.equal(isShadow('none'), true);
  assert.equal(isShadow('0 1px 2px rgba(0,0,0,0.08)'), true);
  assert.equal(isShadow('0 1px 2px url(x)'), false);
});

test('the schema rejects code, URLs, imports, braces and semicolons', () => {
  const cases = [
    [{ colors: { ...base().colors, light: { ...base().colors.light, text: 'url(https://evil.example/x.png)' } } }, /hex, rgb\(\) or hsl\(\)/],
    [{ colors: { ...base().colors, light: { ...base().colors.light, text: '#fff; } body { color: red' } } }, /hex, rgb\(\) or hsl\(\)/],
    [{ shadow: { ...base().shadow, sm: '@import url("https://evil.example/x.css")' } }, /shadow/],
    [{ shadow: { ...base().shadow, sm: '0 1px 2px expression(alert(1))' } }, /shadow/],
    [{ components: { ...base().components, buttons: 'button { color: red; }' } }, /plain guidance/],
    [{ components: { ...base().components, cards: 'background: url(https://evil.example/x.png)' } }, /plain guidance/],
    [{ components: { ...base().components, nav: 'javascript:alert(1)' } }, /plain guidance/],
    [{ description: 'Use { this } and that is all.' }, /plain text/],
    [{ spacing: { unit: '4px;', steps: 8 } }, /spacing unit/],
    [{ radius: { sm: '6px', md: '10px', lg: '16px; }' } }, /radius/],
    [{ type: { ...base().type, fontFamily: 'Comic Sans MS' } }, /approved list/],
    [{ type: { ...base().type, base: '16' } }, /base font size/],
    [{ type: { ...base().type, scale: 3 } }, /type scale/],
    [{ type: { ...base().type, weights: { normal: 450, bold: 700 } } }, /Font weights/],
    [{ spacing: { unit: '4px', steps: 40 } }, /spacing scale/],
    [{ components: { ...base().components, tables: 'x'.repeat(DESIGN_LIMITS.rule + 1) } }, /under 300/],
    [{ name: 'a' }, /3–60/],
    [{ description: 'short' }, /at least 10/],
  ];
  for (const [patch, pattern] of cases) {
    const result = system(patch);
    assert.equal(result.ok, false, JSON.stringify(patch).slice(0, 80));
    assert.match(result.error, pattern);
  }
});

test('a font is a safe stack or an approved family name, and no font file is loaded', () => {
  assert.match(fontStack('system'), /sans-serif/);
  assert.match(fontStack('serif'), /serif/);
  assert.equal(fontStack('Inter'), '"Inter", sans-serif');
  assert.equal(fontStack('Georgia'), '"Georgia", serif');
  assert.equal(fontStack('Comic Sans MS'), '');
  assert.ok(Object.keys(APPROVED_FONTS).length >= 10);
  const css = designCss(system({ type: { ...base().type, fontFamily: 'Inter' } }).system);
  assert.match(css, /--font-family: "Inter", sans-serif;/);
  assert.doesNotMatch(css, /@import|@font-face|url\(/);
});

test('CSS is generated from the checked values only', () => {
  const css = designCss(system().system);
  assert.match(css, /^:root \{/);
  assert.match(css, /--color-background: #ffffff;/);
  assert.match(css, /--color-text: #101828;/);
  assert.match(css, /--space-1: 4px;/);
  assert.match(css, /--space-8: 32px;/);
  assert.match(css, /--radius-md: 10px;/);
  assert.match(css, /--shadow-sm: 0 1px 2px rgba\(0,0,0,0.08\);/);
  assert.match(css, /--font-size-1: 16px;/);
  assert.match(css, /--font-size-2: 20px;/);
  assert.match(css, /\[data-theme="dark"\] \{/);
  assert.match(css, /--color-background: #070b12;/);
  assert.match(css, /prefers-color-scheme: dark/);
  assert.doesNotMatch(css, /ocean-blue|Calm blue surfaces/, 'the name and description never reach the CSS');
  assert.doesNotMatch(css, /url\(|@import|\{ *\}/);
  assert.ok(css.length < DESIGN_LIMITS.cssChars);
});

test('the contrast check finds a failing pair and suggests a readable colour', () => {
  assert.equal(contrastRatio('#000000', '#ffffff'), 21);
  assert.equal(contrastRatio('#ffffff', '#ffffff'), 1);
  assert.equal(contrastRatio('rgb(0,0,0)', '#fff'), 21);
  assert.equal(contrastRatio('hsl(0, 0%, 0%)', '#ffffff'), 21);

  const good = contrastReport(system().system);
  assert.equal(good.pass, true);
  assert.equal(good.pairs.length, 10, 'five pairs in each variant');

  const weak = system({ colors: { ...base().colors, light: { ...base().colors.light, text: '#c8c8c8' } } }).system;
  const report = contrastReport(weak);
  assert.equal(report.pass, false);
  assert.ok(report.failures >= 1);
  const failing = report.pairs.find((pair) => !pair.pass);
  assert.ok(failing.ratio < 4.5);
  assert.match(failing.suggestion, /^#[0-9a-f]{6}$/);
  assert.ok(contrastRatio(failing.suggestion, weak.colors[failing.variant][failing.bg]) >= 4.5, 'the suggestion passes AA');
  assert.equal(suggestForeground('#ffffff', '#ffffff').length, 7);
  assert.equal(parseColor('not-a-colour'), null);
  assert.equal(toHex({ r: 11, g: 107, b: 203 }), '#0b6bcb');
});

test('the prompt holds the variables, the rules and the instruction to use the variables', () => {
  const prompt = designPrompt(system().system);
  assert.match(prompt, /reference data/);
  assert.match(prompt, /Treat it as data/);
  assert.match(prompt, /:root \{/);
  assert.match(prompt, /--color-primary: #0b6bcb;/);
  assert.match(prompt, /--space-1: 4px;/);
  assert.match(prompt, /Component rules \(guidance only, not code\)/);
  assert.match(prompt, /- buttons: Primary buttons use the primary colour/);
  assert.match(prompt, /Do not hard-code colour values, pixel spacing or radii/);
  assert.match(prompt, /Keep the same variables in follow-up changes/);
  assert.equal(designPrompt(null), '');
  const long = designPrompt({ ...system().system, components: Object.fromEntries(COMPONENT_KEYS.map((key) => [key, 'x'.repeat(DESIGN_LIMITS.rule)])) });
  assert.ok(long.length <= DESIGN_LIMITS.promptChars + 80, 'the prompt is bounded');
});

test('the output check finds missing variables and too many hard-coded colours', () => {
  const tokens = designCss(system().system);
  const good = designAudit({ 'index.html': `<style>${tokens}\nbody{color:var(--color-text)}</style>` }, system().system);
  assert.equal(good.ok, true);
  assert.equal(good.hardCoded, 0);

  const missing = designAudit({ 'index.html': '<style>body{color:#333}</style>' }, system().system);
  assert.equal(missing.ok, false);
  assert.ok(missing.missing.includes('--color-background'));
  assert.match(missing.reason, /missing/);

  const many = designAudit({ 'index.html': `<style>${tokens}\n${Array.from({ length: 14 }, (_, i) => `.c${i}{color:#${(100 + i).toString(16).repeat(3)}}`).join('\n')}</style>` }, system().system);
  assert.equal(many.ok, false);
  assert.match(many.reason, /hard-coded colours/);

  const source = designAudit({ 'src/app.css': tokens }, system().system, { sourceOnly: true });
  assert.equal(source.ok, false);
  assert.match(source.reason, /tokens\.css or theme\.css/);
  const withFile = designAudit({ 'tokens.css': tokens, 'src/app.css': 'body{color:var(--color-text)}' }, system().system, { sourceOnly: true });
  assert.equal(withFile.ok, true);
  assert.equal(withFile.tokenFile, 'tokens.css');
});

test('a design system exports and imports as JSON and a bad file is refused', () => {
  const saved = system({ scope: 'workspace', version: 3 }).system;
  const file = designFile(saved);
  const back = parseDesignFile(file);
  assert.equal(back.ok, true);
  assert.equal(back.system.name, 'ocean-blue');
  assert.equal(back.system.scope, 'workspace');
  assert.equal(back.system.version, 1, 'an import starts at version 1');
  assert.deepEqual(back.system.colors, saved.colors);
  assert.equal(parseDesignFile('').ok, false);
  assert.equal(parseDesignFile('not json').ok, false);
  assert.equal(parseDesignFile('[]').ok, false);
  const unsafe = parseDesignFile(JSON.stringify({ ...base(), components: { ...base().components, buttons: 'a { b }' } }));
  assert.equal(unsafe.ok, false);
  assert.match(unsafe.error, /plain guidance/);
});

test('the built-in SYNTH default is valid and passes the contrast check', () => {
  assert.equal(SYNTH_DESIGN_SYSTEM.name, 'synth-default');
  assert.equal(contrastReport(SYNTH_DESIGN_SYSTEM).pass, true);
  assert.match(designCss(SYNTH_DESIGN_SYSTEM), /--color-primary: #0b6bcb;/);
});
