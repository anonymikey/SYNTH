import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const route = readFileSync(new URL('../app/api/design-systems/route.js', import.meta.url), 'utf8');
const store = readFileSync(new URL('../lib/design-store.js', import.meta.url), 'utf8');
const ui = readFileSync(new URL('../components/DesignSystemsSettings.js', import.meta.url), 'utf8');
const builder = readFileSync(new URL('../components/Builder.js', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../components/BuilderLanguageSettings.js', import.meta.url), 'utf8');

test('the design-systems API guards writes, checks versions and reports weak storage', () => {
  assert.equal((route.match(/if \(!requestOriginOk\(request\)\)/g) || []).length, 2, 'POST and DELETE check the Origin');
  assert.equal((route.match(/allowDesignRequest\(owners\.user, 'write'\)/g) || []).length, 2, 'both writes are rate limited');
  assert.match(route, /allowDesignRequest\(owners\.user, 'read'\)/);
  assert.match(route, /429/);
  assert.match(route, /'Retry-After'/);
  assert.equal((route.match(/OWNER_ONLY/g) || []).length, 3, 'the constant and both guards');
  assert.match(route, /if \(scope === 'workspace' && !\(await isAdmin\(request\)\)\)/);
  assert.match(route, /baseVersion: Number\.isInteger\(body\?\.baseVersion\)/);
  assert.match(route, /result\.status \|\| 400/);
  assert.match(route, /if \(body\?\.setDefault === true\)/);
  assert.match(route, /persistent/);
  assert.match(route, /canManageWorkspace: \(await isAdmin\(request\)\)/);
});

test('the store keeps one field per system, a version check, unique names, a cap and one default', () => {
  assert.match(store, /hashPutVersioned/);
  assert.match(store, /baseVersion/);
  assert.match(store, /status: 409/);
  assert.match(store, /claimTemp\(designNameKey/);
  assert.match(store, /DESIGN_LIMITS\.systems/);
  assert.match(store, /designDefaultKey/);
  assert.match(store, /contrastReport\(found\)/);
  assert.match(store, /fails the contrast check/);
  assert.match(store, /if \(found\.isDefault\) await delTemp/);
});

test('the design systems UI lists, creates, duplicates, edits, deletes, imports and exports', () => {
  for (const pattern of [
    /role="dialog" aria-modal="true"/,
    /New design system/,
    /Import JSON/,
    /parseDesignFile\(text\)/,
    /designFile\(system\)/,
    /aria-label=\{`Duplicate \$\{system\.name\}`\}/,
    /aria-label=\{`Export \$\{system\.name\} as JSON`\}/,
    /aria-label=\{`Delete \$\{system\.name\}`\}/,
    /method: 'DELETE'/,
    /baseVersion: system\.id \? system\.version : 0/,
    /type="file" accept="\.json,application\/json"/,
    /SYNTH default/,
    /Apply this system to the imported repository/,
  ]) assert.match(ui, pattern);
  assert.doesNotMatch(ui, /eval\(|new Function/, 'no design text is ever executed');
});

test('the editor shows a live preview in a sandboxed frame and a contrast checker', () => {
  assert.match(ui, /<iframe className="designs-preview" title="Design system preview" sandbox="" srcDoc=\{previewHtml\(designCss\(draft\.system\)\)\} \/>/);
  assert.match(ui, /normalizeDesignSystem\(\{\s*\.\.\.editing/, 'the preview uses checked values only');
  assert.match(ui, /contrastReport\(check\.system\)/);
  assert.match(ui, /WCAG AA 4\.5:1/);
  assert.match(ui, /Use \{pair\.suggestion\}/);
  assert.match(ui, /disabled=\{busy \|\| !report\.pass \|\| system\.isDefault\}/, 'a failing system cannot be the default');
  assert.match(ui, /type="color"/);
  assert.match(ui, /aria-label=\{`\$\{variant\} \$\{role\} colour picker`\}/);
});

test('the builder injects the chosen system, audits the output and repairs once', () => {
  assert.match(builder, /import \{ SYNTH_DESIGN_SYSTEM, designAudit, designPrompt \} from '\.\.\/lib\/design-tokens';/);
  assert.match(builder, /const designApplies = !isGitHubProject \|\| designGitHubOptIn;/);
  assert.match(builder, /const designBlock = designText \? `\\n\\n\$\{designText\}` : '';/);
  assert.match(builder, /\+ designBlock/);
  assert.match(builder, /designPrompt\(designSystem\)/);
  assert.match(builder, /tokens\.css file at the project root/);
  assert.match(builder, /const audit = designAudit\(filesRef\.current, designSystem, \{ sourceOnly: isSourceOnlyLanguage\(projectLanguage\) \}\);/);
  assert.equal((builder.match(/repairDesign\(/g) || []).length, 2, 'one definition and one repair call');
  assert.match(builder, /if \(!audit\.ok\) \{/);
  assert.match(builder, /setDesignGitHubOptIn\(false\); \/\/ an imported repository keeps its own styles/);
  assert.match(builder, /const designSystem = useMemo\(\(\) => \{/);
  assert.match(builder, /fetch\('\/api\/design-systems', \{ cache: 'no-store' \}\)/);
  assert.equal((builder.match(/<DesignSystemsSettings open=\{designsOpen\}/g) || []).length, 2, 'the welcome and workspace views both show it');
  assert.match(builder, /designCount=\{designs\.length\}/);
});

test('Settings offers a Design systems section that opens the dialog', () => {
  assert.match(settings, /builder-designs-section/);
  assert.match(settings, /Manage design systems/);
  assert.match(settings, /onOpenDesignSystems/);
  assert.match(builder, /onOpenDesignSystems=\{\(\) => \{ setSettingsOpen\(false\); setDesignsOpen\(true\); \}\}/);
});
