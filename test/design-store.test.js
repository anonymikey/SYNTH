import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deleteDesignSystem,
  designKey,
  listDesignSystems,
  saveDesignSystem,
  setDefaultDesignSystem,
} from '../lib/design-store.js';
import { DESIGN_LIMITS } from '../lib/design-tokens.js';

const draft = () => ({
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
  components: { buttons: 'Primary buttons use the primary colour.', inputs: '', cards: '', tables: '', nav: '' },
});

let counter = 0;
const owner = () => `owner_${Date.now()}_${counter++}`;

test('a design system is saved, listed and updated with a new version', async () => {
  const me = owner();
  const created = await saveDesignSystem(draft(), { scope: 'personal', owner: me });
  assert.equal(created.ok, true);
  assert.match(created.system.id, /^ds_[A-Za-z0-9_-]+$/);
  assert.equal(created.system.version, 1);
  assert.equal(created.system.isDefault, false);

  const listed = await listDesignSystems('personal', me);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].name, 'ocean-blue');

  const updated = await saveDesignSystem({ ...created.system, description: 'Calm blue surfaces with a warm accent for dashboards.' }, { scope: 'personal', owner: me, baseVersion: 1 });
  assert.equal(updated.ok, true);
  assert.equal(updated.system.id, created.system.id);
  assert.equal(updated.system.version, 2);
  assert.equal((await listDesignSystems('personal', me)).length, 1);
});

test('a save made from an old version is refused with 409 and the stored system stays', async () => {
  const me = owner();
  const created = await saveDesignSystem(draft(), { scope: 'personal', owner: me });
  const next = await saveDesignSystem({ ...created.system, description: 'Calm blue surfaces for dashboards and reports.' }, { scope: 'personal', owner: me, baseVersion: 1 });
  assert.equal(next.ok, true);
  const stale = await saveDesignSystem({ ...created.system, description: 'Calm blue surfaces for a marketing site.' }, { scope: 'personal', owner: me, baseVersion: 1 });
  assert.equal(stale.ok, false);
  assert.equal(stale.status, 409);
  assert.equal(stale.conflict, true);
  const listed = await listDesignSystems('personal', me);
  assert.equal(listed[0].version, 2);
  assert.match(listed[0].description, /dashboards and reports/);
});

test('two saves of different systems at the same time both land', async () => {
  const me = owner();
  const [a, b] = await Promise.all([
    saveDesignSystem(draft(), { scope: 'personal', owner: me }),
    saveDesignSystem({ ...draft(), name: 'warm-sand', description: 'Warm sand surfaces for a calm reading page.' }, { scope: 'personal', owner: me }),
  ]);
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.deepEqual((await listDesignSystems('personal', me)).map((item) => item.name).sort(), ['ocean-blue', 'warm-sand']);
});

test('a name is unique in its scope and a scope keeps at most the cap', async () => {
  const me = owner();
  await saveDesignSystem(draft(), { scope: 'personal', owner: me });
  const twice = await saveDesignSystem(draft(), { scope: 'personal', owner: me });
  assert.equal(twice.ok, false);
  assert.equal(twice.status, 409);
  assert.match(twice.error, /already exists in this scope/);

  const other = owner();
  for (let n = 0; n < DESIGN_LIMITS.systems; n += 1) {
    const made = await saveDesignSystem({ ...draft(), name: `system-${n}` }, { scope: 'personal', owner: other });
    assert.equal(made.ok, true, `system-${n} is saved`);
  }
  const extra = await saveDesignSystem({ ...draft(), name: 'one-too-many' }, { scope: 'personal', owner: other });
  assert.equal(extra.ok, false);
  assert.equal(extra.status, 409);
  assert.match(extra.error, new RegExp(`keep ${DESIGN_LIMITS.systems} design systems`));
});

test('one default per scope, and a system that fails contrast cannot become the default', async () => {
  const me = owner();
  const first = await saveDesignSystem(draft(), { scope: 'personal', owner: me });
  const second = await saveDesignSystem({ ...draft(), name: 'warm-sand', description: 'Warm sand surfaces for a calm reading page.' }, { scope: 'personal', owner: me });

  const set = await setDefaultDesignSystem(first.system.id, { scope: 'personal', owner: me });
  assert.equal(set.ok, true);
  let listed = await listDesignSystems('personal', me);
  assert.equal(listed.filter((item) => item.isDefault).length, 1);
  assert.equal(listed.find((item) => item.isDefault).id, first.system.id);

  const moved = await setDefaultDesignSystem(second.system.id, { scope: 'personal', owner: me });
  assert.equal(moved.ok, true);
  listed = await listDesignSystems('personal', me);
  assert.equal(listed.filter((item) => item.isDefault).length, 1, 'only one default');
  assert.equal(listed.find((item) => item.isDefault).id, second.system.id);

  const weak = await saveDesignSystem({
    ...draft(),
    name: 'low-contrast',
    description: 'A system with text that is too light on its background.',
    colors: { ...draft().colors, light: { ...draft().colors.light, text: '#f2f2f2' } },
  }, { scope: 'personal', owner: me });
  assert.equal(weak.ok, true, 'the schema accepts it');
  const blocked = await setDefaultDesignSystem(weak.system.id, { scope: 'personal', owner: me });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.status, 409);
  assert.match(blocked.error, /fails the contrast check/);
  assert.equal((await listDesignSystems('personal', me)).find((item) => item.isDefault).id, second.system.id, 'the old default stays');

  const cleared = await setDefaultDesignSystem('', { scope: 'personal', owner: me });
  assert.equal(cleared.ok, true);
  assert.equal((await listDesignSystems('personal', me)).some((item) => item.isDefault), false);
});

test('a delete removes the system and clears the default', async () => {
  const me = owner();
  const created = await saveDesignSystem(draft(), { scope: 'personal', owner: me });
  await setDefaultDesignSystem(created.system.id, { scope: 'personal', owner: me });
  const removed = await deleteDesignSystem(created.system.id, { scope: 'personal', owner: me });
  assert.deepEqual(removed, { ok: true, deleted: created.system.id });
  assert.deepEqual(await listDesignSystems('personal', me), []);
  assert.equal((await deleteDesignSystem(created.system.id, { scope: 'personal', owner: me })).ok, false);
  assert.equal((await deleteDesignSystem('../etc/passwd', { scope: 'personal', owner: me })).ok, false);
});

test('personal and workspace systems are separate and the key is clean', async () => {
  const me = owner();
  const space = `space_${me}`;
  await saveDesignSystem(draft(), { scope: 'personal', owner: me });
  const shared = await saveDesignSystem({ ...draft(), name: 'brand-system', description: 'The shared brand colours for every page.' }, { scope: 'workspace', owner: space });
  assert.equal(shared.ok, true);
  assert.equal((await listDesignSystems('personal', me)).length, 1);
  assert.equal((await listDesignSystems('workspace', space)).length, 1);
  assert.equal((await listDesignSystems('workspace', me)).length, 0, 'a personal id is not a workspace');
  assert.equal(designKey('personal', 'abc-123'), 'designs:personal:abc-123');
  assert.equal(designKey('workspace', 'a/b c'), 'designs:workspace:abc');
  assert.equal(designKey('unknown', 'x'), 'designs:personal:x');
});
