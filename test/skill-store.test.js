import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteSkill, listSkills, saveSkill, skillKey } from '../lib/skill-store.js';
import { SKILL_LIMITS } from '../lib/skills.js';

const draft = {
  name: 'habit-reminders',
  description: 'Use when the user asks for habit reminders or daily check-ins.',
  instructions: '# Steps\n\n1. Ask which habits matter.\n2. Add one reminder per habit.',
};
let counter = 0;
const owner = () => `owner_${Date.now()}_${counter++}`;

test('a skill is saved, listed and updated with a new version', async () => {
  const me = owner();
  const created = await saveSkill(draft, { scope: 'personal', owner: me });
  assert.equal(created.ok, true);
  assert.match(created.skill.id, /^sk_[A-Za-z0-9_-]+$/);
  assert.equal(created.skill.version, 1);
  assert.equal(created.skill.enabled, true);
  assert.ok(created.skill.createdAt > 0);

  const listed = await listSkills('personal', me);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].name, 'habit-reminders');

  const updated = await saveSkill({ ...created.skill, instructions: '# Steps\n\n1. Ask.\n2. Remind.' }, { scope: 'personal', owner: me });
  assert.equal(updated.ok, true);
  assert.equal(updated.skill.id, created.skill.id, 'an update keeps the id');
  assert.equal(updated.skill.version, 2);
  assert.equal(updated.skill.createdAt, created.skill.createdAt);
  assert.equal((await listSkills('personal', me)).length, 1, 'an update does not add a second skill');
});

test('a disabled skill is stored but stays off, and a delete removes it', async () => {
  const me = owner();
  const created = await saveSkill({ ...draft, enabled: false }, { scope: 'personal', owner: me });
  assert.equal(created.skill.enabled, false);
  const off = await saveSkill({ ...created.skill, enabled: true }, { scope: 'personal', owner: me });
  assert.equal(off.skill.enabled, true);
  assert.equal(off.skill.version, 2);

  const removed = await deleteSkill(created.skill.id, { scope: 'personal', owner: me });
  assert.deepEqual(removed, { ok: true, deleted: created.skill.id });
  assert.deepEqual(await listSkills('personal', me), []);
  assert.equal((await deleteSkill(created.skill.id, { scope: 'personal', owner: me })).ok, false);
  assert.equal((await deleteSkill('../etc/passwd', { scope: 'personal', owner: me })).ok, false);
});

test('personal and workspace skills are separate', async () => {
  const me = owner();
  const space = `space_${me}`;
  await saveSkill(draft, { scope: 'personal', owner: me });
  const shared = await saveSkill({ ...draft, name: 'brand-voice', description: 'Use when you write marketing copy.' }, { scope: 'workspace', owner: space });
  assert.equal(shared.ok, true);
  assert.equal((await listSkills('personal', me)).length, 1);
  assert.equal((await listSkills('workspace', space)).length, 1);
  assert.equal((await listSkills('workspace', me)).length, 0, 'a personal id is not a workspace');
});

test('invalid input is refused and nothing is written', async () => {
  const me = owner();
  const bad = await saveSkill({ name: 'x', description: 'too short', instructions: '' }, { scope: 'personal', owner: me });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /name/i);
  assert.deepEqual(await listSkills('personal', me), []);
});

test('two saves of the same skill made from the same version cannot overwrite each other', async () => {
  const me = owner();
  const created = await saveSkill(draft, { scope: 'personal', owner: me });
  assert.equal(created.skill.version, 1);

  const [first, second] = await Promise.all([
    saveSkill({ ...created.skill, instructions: '# Steps\n\nWrite the first text.' }, { scope: 'personal', owner: me, baseVersion: 1 }),
    saveSkill({ ...created.skill, instructions: '# Steps\n\nWrite the second text.' }, { scope: 'personal', owner: me, baseVersion: 1 }),
  ]);
  const winners = [first, second].filter((result) => result.ok);
  const losers = [first, second].filter((result) => !result.ok);
  assert.equal(winners.length, 1, 'exactly one save wins');
  assert.equal(losers.length, 1, 'the other save is refused');
  assert.equal(losers[0].status, 409);
  assert.equal(losers[0].conflict, true);
  assert.match(losers[0].error, /changed since you opened it/);

  const listed = await listSkills('personal', me);
  assert.equal(listed.length, 1, 'the loser did not add a second copy');
  assert.equal(listed[0].version, 2);
  assert.ok(listed[0].instructions.includes(winners[0].skill.instructions.split('\n\n')[1]), 'the stored text is the winner');
});

test('a save made from an old version is refused, and the stored skill stays as it was', async () => {
  const me = owner();
  const created = await saveSkill(draft, { scope: 'personal', owner: me });
  const next = await saveSkill({ ...created.skill, description: 'Use when the user asks for a daily habit check-in.' }, { scope: 'personal', owner: me, baseVersion: 1 });
  assert.equal(next.ok, true);
  assert.equal(next.skill.version, 2);

  const stale = await saveSkill({ ...created.skill, description: 'Use when the user asks for a weekly habit check-in.' }, { scope: 'personal', owner: me, baseVersion: 1 });
  assert.equal(stale.ok, false);
  assert.equal(stale.status, 409);
  const listed = await listSkills('personal', me);
  assert.equal(listed[0].version, 2);
  assert.match(listed[0].description, /daily habit check-in/);
});

test('two different skills are saved at the same time without a loss', async () => {
  const me = owner();
  const [a, b] = await Promise.all([
    saveSkill(draft, { scope: 'personal', owner: me }),
    saveSkill({ ...draft, name: 'brand-voice', description: 'Use when you write marketing copy.' }, { scope: 'personal', owner: me }),
  ]);
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  const listed = await listSkills('personal', me);
  assert.deepEqual(listed.map((skill) => skill.name).sort(), ['brand-voice', 'habit-reminders'], 'both skills are kept');
});

test('a skill name is unique in its scope but may repeat in another scope', async () => {
  const me = owner();
  const space = `space_${me}`;
  const first = await saveSkill(draft, { scope: 'personal', owner: me });
  assert.equal(first.ok, true);

  const twice = await saveSkill({ ...draft, instructions: '# Steps\n\nA second copy.' }, { scope: 'personal', owner: me });
  assert.equal(twice.ok, false);
  assert.equal(twice.status, 409);
  assert.match(twice.error, /already exists in this scope/);
  assert.equal((await listSkills('personal', me)).length, 1);

  const shared = await saveSkill({ ...draft, name: 'other-name', description: 'Use when you write a launch note.' }, { scope: 'personal', owner: me });
  const renamed = await saveSkill({ ...shared.skill, name: 'habit-reminders' }, { scope: 'personal', owner: me, baseVersion: shared.skill.version });
  assert.equal(renamed.ok, false, 'a rename cannot take a name that is in use');
  assert.equal(renamed.status, 409);

  const elsewhere = await saveSkill(draft, { scope: 'workspace', owner: space });
  assert.equal(elsewhere.ok, true, 'the same name is free in another scope');
  const anotherUser = await saveSkill(draft, { scope: 'personal', owner: owner() });
  assert.equal(anotherUser.ok, true, 'the same name is free for another user');
});

test('one scope keeps at most the skill limit', async () => {
  const me = owner();
  for (let n = 0; n < SKILL_LIMITS.skills; n += 1) {
    const made = await saveSkill({ ...draft, name: `skill-${n}` }, { scope: 'personal', owner: me });
    assert.equal(made.ok, true, `skill-${n} is saved`);
  }
  assert.equal((await listSkills('personal', me)).length, SKILL_LIMITS.skills);
  const extra = await saveSkill({ ...draft, name: 'one-too-many' }, { scope: 'personal', owner: me });
  assert.equal(extra.ok, false);
  assert.equal(extra.status, 409);
  assert.match(extra.error, new RegExp(`keep ${SKILL_LIMITS.skills} skills`));
  assert.equal((await listSkills('personal', me)).length, SKILL_LIMITS.skills, 'nothing extra is stored');
});

test('a name is released when its skill is deleted or renamed', async () => {
  const me = owner();
  const created = await saveSkill(draft, { scope: 'personal', owner: me });
  await deleteSkill(created.skill.id, { scope: 'personal', owner: me });
  const again = await saveSkill(draft, { scope: 'personal', owner: me });
  assert.equal(again.ok, true, 'the name can be used again after a delete');
});

test('a save with an unknown id is refused instead of making a copy', async () => {
  const me = owner();
  const missing = await saveSkill({ ...draft, id: 'sk_nothere' }, { scope: 'personal', owner: me });
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 404);
  assert.deepEqual(await listSkills('personal', me), []);
});

test('the storage key is built from clean parts only', () => {
  assert.equal(skillKey('personal', 'abc-123'), 'skills:personal:abc-123');
  assert.equal(skillKey('workspace', 'a/b c'), 'skills:workspace:abc');
  assert.equal(skillKey('unknown', 'x'), 'skills:personal:x', 'an unknown scope cannot reach the workspace store');
  assert.equal(skillKey('personal', ''), 'skills:personal:unknown');
});
