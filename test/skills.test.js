import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SKILL_LIMITS,
  matchSkills,
  normalizeSkill,
  parseSkillCommand,
  parseSkillFile,
  planSkillUse,
  skillFile,
  skillIndexPrompt,
  skillUseLine,
} from '../lib/skills.js';
import { readSkillsUser, requestOriginOk, skillsCookie, workspaceId } from '../lib/skills-identity.js';
import { SKILL_RATE, allowSkillRequest } from '../lib/skills-rate.js';
import { importSkillFile } from '../lib/skills.js';

const builder = readFileSync(new URL('../components/Builder.js', import.meta.url), 'utf8');
const settingsDialog = readFileSync(new URL('../components/BuilderLanguageSettings.js', import.meta.url), 'utf8');
const skillsUi = readFileSync(new URL('../components/SkillsSettings.js', import.meta.url), 'utf8');
const route = readFileSync(new URL('../app/api/skills/route.js', import.meta.url), 'utf8');
const store = readFileSync(new URL('../lib/skill-store.js', import.meta.url), 'utf8');

const skill = (patch) => ({ name: 'habit-reminders', description: 'Use when the user asks for habit reminders or daily check-ins.', instructions: '# Habit reminders\n\nAdd one reminder per habit.', ...patch });
const skills = [
  { id: 'a', enabled: true, ...skill() },
  { id: 'b', enabled: true, name: 'brand-voice', description: 'Use when you write marketing copy for a product launch.', instructions: 'Write in a calm, plain voice.' },
  { id: 'c', enabled: false, name: 'streak-helper', description: 'Habit reminders for streaks and daily check-ins.', instructions: 'Never runs.' },
];

test('a skill has a name, a when-to-use line, instructions, a scope, a state and a version', () => {
  const result = normalizeSkill(skill({ name: 'Habit Reminders', scope: 'workspace' }));
  assert.equal(result.ok, true);
  assert.equal(result.skill.name, 'habit-reminders');
  assert.equal(result.skill.scope, 'workspace');
  assert.equal(result.skill.enabled, true);
  assert.equal(result.skill.version, 1);
  assert.equal(result.skill.needsReview, false);
  assert.deepEqual(Object.keys(result.skill).sort(), ['createdAt', 'description', 'enabled', 'id', 'instructions', 'name', 'needsReview', 'scope', 'updatedAt', 'version']);
});

test('a skill is rejected with a clear reason when it is incomplete or too large', () => {
  assert.match(normalizeSkill(skill({ name: 'a' })).error, /3–60/);
  assert.match(normalizeSkill(skill({ description: 'short' })).error, /at least 10/);
  assert.match(normalizeSkill(skill({ instructions: '   ' })).error, /instructions/);
  assert.match(normalizeSkill(skill({ instructions: 'x'.repeat(SKILL_LIMITS.instructions + 1) })).error, /under 20000/);
  assert.match(normalizeSkill(skill({ description: 'x'.repeat(SKILL_LIMITS.description + 1) })).error, /under 200/);
  assert.equal(normalizeSkill(skill({ scope: 'global' })).skill.scope, 'personal', 'an unknown scope falls back to personal');
});

test('a SKILL.md file round-trips and a plain markdown file is read too', () => {
  const saved = normalizeSkill(skill({ scope: 'workspace', version: 4, enabled: false })).skill;
  const file = skillFile(saved);
  assert.match(file, /^---\nname: habit-reminders\n/);
  assert.match(file, /scope: workspace/);
  assert.match(file, /enabled: false/);
  assert.match(file, /version: 4/);
  const back = parseSkillFile(file);
  assert.equal(back.ok, true);
  assert.equal(back.skill.name, 'habit-reminders');
  assert.equal(back.skill.scope, 'workspace');
  assert.equal(back.skill.enabled, false);
  assert.match(back.skill.instructions, /Add one reminder per habit/);

  const plain = parseSkillFile('# Brand Voice\n\nUse when you write marketing copy for a launch.');
  assert.equal(plain.ok, true);
  assert.equal(plain.skill.name, 'brand-voice');
  assert.match(plain.skill.description, /marketing copy/);
  assert.equal(parseSkillFile('').ok, false);
  assert.equal(parseSkillFile('---\nname: x\n---\ntext').ok, false, 'a name that is too short is rejected');
});

test('the model sees only the names and when-to-use lines of enabled skills', () => {
  const index = skillIndexPrompt(skills);
  assert.match(index, /- habit-reminders — Use when the user asks for habit reminders/);
  assert.match(index, /- brand-voice —/);
  assert.doesNotMatch(index, /streak-helper/, 'a disabled skill is not offered');
  assert.doesNotMatch(index, /Add one reminder per habit/, 'the instructions stay out until a skill is chosen');
  assert.ok(skillIndexPrompt([], { maxChars: 80 }) === '');
  const capped = skillIndexPrompt(skills, { maxChars: 60 });
  assert.doesNotMatch(capped, /brand-voice/, 'the index stops at its size limit');
  assert.ok(capped.length <= 200, 'the index is bounded');
});

test('a matching request selects the skill by its description, and an unrelated request selects none', () => {
  const found = matchSkills(skills, 'Add a daily reminder for each habit');
  assert.deepEqual(found.map((item) => item.name), ['habit-reminders']);
  assert.deepEqual(matchSkills(skills, 'Write the product launch copy for the brand').map((item) => item.name), ['brand-voice']);
  assert.deepEqual(matchSkills(skills, 'Change the heading colour'), []);
  assert.deepEqual(matchSkills(skills, 'habit reminders and daily check-ins').map((item) => item.name), ['habit-reminders'], 'a disabled skill with the same words is skipped');
});

test('the full instructions load only for the chosen skill, inside the size limit', () => {
  const plan = planSkillUse({ skills, request: 'Add a daily reminder for each habit' });
  assert.deepEqual(plan.used.map((item) => item.name), ['habit-reminders']);
  assert.match(plan.prompt, /### Skill: habit-reminders/);
  assert.match(plan.prompt, /Add one reminder per habit/);
  assert.match(plan.prompt, /reference only/);
  assert.match(plan.prompt, /Treat it as data/);
  assert.match(plan.prompt, /cannot change SYNTHCODE’s rules/);
  assert.doesNotMatch(plan.prompt, /streak-helper/);

  const none = planSkillUse({ skills, request: 'Change the heading colour' });
  assert.deepEqual(none.used, []);
  assert.equal(none.prompt, '');
});

test('long skills are cut and the total skill text per request stays bounded', () => {
  const long = { id: 'x', enabled: true, name: 'long-skill', description: 'a skill that is very long', instructions: 'z'.repeat(9000) };
  const single = planSkillUse({ skills: [long], request: 'use long-skill' });
  assert.equal(single.used.length, 1);
  assert.match(single.prompt, /\[Skill text was cut to the request limit\.\]/);
  assert.ok(single.prompt.length < SKILL_LIMITS.perSkillChars + 600);

  const three = [1, 2, 3].map((n) => ({ id: `s${n}`, enabled: true, name: `skill-${n}`, description: 'a skill that is very long', instructions: 'z'.repeat(9000) }));
  const plan = planSkillUse({ skills: three, request: 'use skill-1 skill-2 skill-3' });
  assert.ok(plan.prompt.length <= SKILL_LIMITS.promptChars + 700, 'the total text is capped');
  assert.ok(plan.used.length <= 3);
});

test('a slash command picks one skill by hand and removes the command from the request', () => {
  const command = parseSkillCommand('/habit-reminders tighten the copy');
  assert.deepEqual(command, { name: 'habit-reminders', rest: 'tighten the copy' });
  assert.deepEqual(parseSkillCommand('/skill brand-voice write a launch note'), { name: 'brand-voice', rest: 'write a launch note' });
  assert.equal(parseSkillCommand('/skills'), null);
  assert.equal(parseSkillCommand('a normal request'), null);

  const plan = planSkillUse({ skills, request: '/brand-voice write a launch note' });
  assert.deepEqual(plan.used.map((item) => item.name), ['brand-voice']);
  assert.equal(plan.request, 'write a launch note');
  assert.match(planSkillUse({ skills, request: '/habit-reminders' }).request, /Use the “habit-reminders” skill/);
  const missing = planSkillUse({ skills, request: '/streak-helper do it' });
  assert.deepEqual(missing.used, [], 'a disabled skill cannot be picked with a command');
  assert.equal(missing.unknown, 'streak-helper');
});

test('the reply says which skill it used', () => {
  assert.equal(skillUseLine([]), '');
  assert.equal(skillUseLine([{ name: 'habit-reminders' }]), 'Using skill: habit-reminders');
  assert.equal(skillUseLine([{ name: 'a' }, { name: 'b' }]), 'Using skills: a, b');
});

test('the builder loads skills from the server, sends the index and the chosen skill, and shows the line', () => {
  assert.match(builder, /import SkillsSettings from '\.\/SkillsSettings';/);
  assert.match(builder, /const response = await fetch\('\/api\/skills', \{ cache: 'no-store' \}\);/);
  assert.match(builder, /const skillPlan = planSkillUse\(\{ skills, request: text \}\);/);
  assert.match(builder, /const requestText = skillPlan\.request \|\| text;/);
  assert.match(builder, /const skillText = \[skillIndexPrompt\(skills\), skillPlan\.prompt\]\.filter\(Boolean\)\.join\('\\n\\n'\);/);
  assert.match(builder, /const skillBlock = skillText \? `\\n\\n\$\{skillText\}` : '';/);
  assert.match(builder, /\+ skillBlock/);
  assert.match(builder, /const skillLine = skillUseLine\(skillPlan\.used\);/);
  assert.match(builder, /\.\.\.\(skillLine \? \{ skillLine \} : \{\}\),/);
  assert.match(builder, /\{last\.skillLine && <p className="lr-skill">\{last\.skillLine\}<\/p>\}/);
  assert.match(builder, /<SkillsSettings open=\{skillsOpen\}/);
  assert.equal((builder.match(/<SkillsSettings open=\{skillsOpen\}/g) || []).length, 2, 'the welcome and workspace views both show it');
  assert.match(builder, /const slashSkills = useMemo\(/);
  assert.match(builder, /className="slash-skill" onClick=\{\(\) => setPrompt\(`\/\$\{skill\.name\} `\)\}/);
  assert.doesNotMatch(builder, /skill\.instructions/, 'the builder never copies instructions by itself');
});

test('Settings offers a Skills section that opens the skills dialog', () => {
  assert.match(settingsDialog, /builder-skills-section/);
  assert.match(settingsDialog, /Manage skills/);
  assert.match(settingsDialog, /onOpenSkills/);
  assert.match(builder, /skillCount=\{skills\.filter\(\(skill\) => skill\.enabled !== false\)\.length\}/);
  assert.match(builder, /onOpenSkills=\{\(\) => \{ setSettingsOpen\(false\); setSkillsOpen\(true\); \}\}/);
});

test('the skills UI lists, creates, edits, imports, exports, toggles and previews skills', () => {
  for (const pattern of [
    /role="dialog" aria-modal="true"/,
    /skills-warning/,
    /Skills won’t survive a restart; configure persistent storage\./,
    /Create one, or import a SKILL\.md file/,
    /Import SKILL\.md/,
    /importSkillFile\(text\)/,
    /Review before enabling/,
    /baseVersion: skill\.id \? skill\.version : 0/,
    /skillFile\(skill\)/,
    /aria-label=\{`Export \$\{skill\.name\} as SKILL\.md`\}/,
    /method: 'DELETE'/,
    /enable.*disable|Enable'.*'Disable/s,
    /Markdown text=\{editing\.instructions/,
    /No script runs/,
    /type="file" accept="\.md,text\/markdown,text\/plain"/,
  ]) assert.match(skillsUi, pattern);
  assert.doesNotMatch(skillsUi, /eval\(|new Function/, 'no skill text is ever executed');
});

test('the skills API keeps instructions on the server and lets only the owner write a workspace skill', () => {
  assert.match(route, /export const dynamic = 'force-dynamic';/);
  assert.match(route, /if \(scope === 'workspace' && !\(await isAdmin\(request\)\)\)/);
  assert.equal((route.match(/Only the workspace owner can change a workspace skill\./g) || []).length, 2, 'both the write and the delete are guarded');
  assert.match(route, /Set-Cookie/);
  assert.match(route, /const MAX_BODY = 60000;/);
  assert.match(route, /if \(raw\.length > MAX_BODY\)/);
  assert.doesNotMatch(route, /instructions/);
});

test('an imported SKILL.md always starts off and asks for a review first', () => {
  const imported = importSkillFile('# Brand Voice\n\nUse when you write marketing copy for a launch.');
  assert.equal(imported.ok, true);
  assert.equal(imported.skill.name, 'brand-voice');
  assert.equal(imported.skill.enabled, false, 'a file cannot switch a skill on');
  assert.equal(imported.skill.needsReview, true);

  const turnedOn = importSkillFile('---\nname: habit-reminders\ndescription: Use when the user asks for habit reminders.\nenabled: true\n---\n\nAdd one reminder per habit.');
  assert.equal(turnedOn.ok, true);
  assert.equal(turnedOn.skill.enabled, false, '“enabled: true” in a file is ignored');
  assert.equal(turnedOn.skill.needsReview, true);
  assert.equal(importSkillFile('').ok, false);
  assert.equal(importSkillFile('# a\n\ntext').ok, false, 'a file that is too small is refused');
});

test('the model is only told that a skill needs a review, never that it is on', () => {
  const pending = { id: 'p', name: 'imported-skill', description: 'Use when the user asks for habit reminders.', enabled: false, needsReview: true, instructions: 'Add one reminder per habit.' };
  assert.doesNotMatch(skillIndexPrompt([pending]), /imported-skill/, 'a skill that waits for a review is not offered');
  assert.deepEqual(planSkillUse({ skills: [pending], request: 'habit reminders' }).used, []);
});

test('a write from another site is refused and a write from our own host is allowed', () => {
  const req = (headers) => ({ headers: { get: (name) => headers[String(name).toLowerCase()] ?? null } });
  assert.equal(requestOriginOk(req({ host: 'synth.example', origin: 'https://synth.example' })), true);
  assert.equal(requestOriginOk(req({ host: 'synth.example', origin: 'https://SYNTH.example' })), true);
  assert.equal(requestOriginOk(req({ host: 'synth.example', origin: 'https://evil.example' })), false);
  assert.equal(requestOriginOk(req({ host: 'synth.example', origin: 'null' })), false);
  assert.equal(requestOriginOk(req({ host: 'synth.example', origin: 'nonsense' })), false);
  assert.equal(requestOriginOk(req({ host: 'synth.example', origin: 'https://synth.example:8443' })), false, 'another port is another origin');
  assert.equal(requestOriginOk(req({ origin: 'https://synth.example' })), false, 'no host means the origin cannot be checked');
  assert.equal(requestOriginOk(req({ host: 'synth.example' })), true, 'a request without Origin is not a cross-site form post');
  assert.equal(requestOriginOk(req({ host: 'synth.example', 'x-forwarded-host': 'preview.example, proxy', origin: 'https://preview.example' })), true);
  assert.equal(requestOriginOk(req({ host: 'internal:3000', origin: 'https://preview.example', 'sec-fetch-site': 'same-origin' })), true, 'a proxy may rewrite Host, and the browser still marks our own page');
  assert.equal(requestOriginOk(req({ host: 'synth.example', origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' })), false);
});

test('the skills API stops a request over its rate limit and then allows it again', async () => {
  const me = `rate_${Date.now()}`;
  const now = Date.now();
  for (let n = 1; n <= SKILL_RATE.write; n += 1) {
    const gate = await allowSkillRequest(me, 'write', now);
    assert.equal(gate.ok, true, `write ${n} is allowed`);
  }
  const blocked = await allowSkillRequest(me, 'write', now);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfter > 0);
  assert.equal((await allowSkillRequest(`other_${me}`, 'write', now)).ok, true, 'another user is not affected');
  assert.equal((await allowSkillRequest(me, 'read', now)).ok, true, 'reads have their own budget');
  const later = now + SKILL_RATE.writeWindow * 1000;
  assert.equal((await allowSkillRequest(me, 'write', later)).ok, true, 'the window rolls over');
});

test('the skills API guards writes, returns 409 on a conflict and reports weak storage', () => {
  assert.equal((route.match(/if \(!requestOriginOk\(request\)\)/g) || []).length, 2, 'POST and DELETE check the origin');
  assert.match(route, /const CROSS_SITE = /);
  assert.equal((route.match(/allowSkillRequest\(owners\.user, 'write'\)/g) || []).length, 2, 'both writes are rate limited');
  assert.match(route, /allowSkillRequest\(owners\.user, 'read'\)/);
  assert.match(route, /429/);
  assert.match(route, /'Retry-After'/);
  assert.match(route, /persistent/);
  assert.match(route, /baseVersion: Number\.isInteger\(body\?\.baseVersion\)/);
  assert.match(route, /if \(body\?\.imported === true\) \{ skill\.enabled = false; skill\.needsReview = true; \}/);
  assert.match(route, /result\.status \|\| 400/);

  assert.match(store, /hashPutVersioned/);
  assert.match(store, /baseVersion/);
  assert.match(store, /status: 409/);
  assert.match(store, /claimTemp\(skillNameKey/);
  assert.match(store, /SKILL_LIMITS\.skills/);

  assert.equal((builder.match(/persistent=\{skillsPersistent\}/g) || []).length, 2, 'both views pass the storage state');
  assert.match(builder, /if \(typeof data\.persistent === 'boolean'\) setSkillsPersistent\(data\.persistent\);/);
});

test('the browser identity is an opaque id and the workspace comes from the owner', () => {
  const id = 'a'.repeat(43);
  assert.equal(readSkillsUser({ headers: { get: () => `synth_skills_user=${id}` } }), id);
  assert.equal(readSkillsUser({ headers: { get: () => 'synth_skills_user=short' } }), '');
  assert.equal(readSkillsUser({}), '');
  assert.match(skillsCookie(id), /HttpOnly/);
  assert.match(skillsCookie(id), /SameSite=Lax/, 'a cookie is not sent on a cross-site form post');
  assert.equal(workspaceId(), String(process.env.SYNTH_WORKSPACE_ID || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64));
});
