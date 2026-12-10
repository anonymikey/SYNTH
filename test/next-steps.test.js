import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextStepChips, safeNextStepChips } from '../lib/next-steps.js';

const builder = readFileSync(new URL('../components/Builder.js', import.meta.url), 'utf8');

const page = (body) => ({ 'index.html': `<!doctype html><html lang="en"><body>${body}</body></html>` });
const habitProject = { ...page('<h1>Habits</h1><ul id="list"></ul>'), 'script.js': 'const habits = [{ name: "Read", done: false }];\nrender(habits);' };
const budgetProject = { ...page('<h1>Budget</h1><table></table>'), 'script.js': 'const budget = [];\nconst expenses = [];' };
const savedHabits = {
  ...page('<h1>Habits</h1><ul id="list"></ul>'),
  'script.js': 'const habits = JSON.parse(localStorage.getItem("habits") || "[]");\nrender(habits);',
};

const labels = (chips) => chips.map((chip) => chip.label);

test('a habit tracker gets chips about habits, not about spacing', () => {
  const chips = nextStepChips({ files: habitProject, language: 'web', request: 'Build a habit tracker with streaks' });
  assert.equal(chips.length, 3);
  assert.ok(labels(chips).includes('Save habits between visits'));
  assert.ok(labels(chips).every((label) => !/spacing|visual hierarchy/i.test(label)));
  assert.ok(chips.every((chip) => chip.prompt.length > chip.label.length), 'each chip fills a clear request');
});

test('the chips change with the project', () => {
  const habit = labels(nextStepChips({ files: habitProject, language: 'web', request: 'Build a habit tracker' }));
  const budget = labels(nextStepChips({ files: budgetProject, language: 'web', request: 'Build a budget dashboard' }));
  assert.notDeepEqual(habit, budget);
  assert.ok(budget.some((label) => /budget|spending/i.test(label)));
  assert.ok(!budget.some((label) => /habit/i.test(label)));
});

test('a feature already in the code, or already asked for, is not suggested again', () => {
  const done = labels(nextStepChips({ files: savedHabits, language: 'web', request: 'Build a habit tracker' }));
  assert.ok(!done.includes('Save habits between visits'), 'localStorage is already used');
  const asked = labels(nextStepChips({ files: habitProject, language: 'web', request: 'Add streak reminders to every habit' }));
  assert.ok(!asked.includes('Add streak reminders'), 'the last request already asked for it');
  const remembered = labels(nextStepChips({ files: habitProject, language: 'web', request: 'Change the heading', history: [{ text: 'Save the habits between visits' }] }));
  assert.ok(!remembered.includes('Save habits between visits'), 'an earlier request already asked for it');
});

test('the chips change with the last request', () => {
  const before = labels(nextStepChips({ files: habitProject, language: 'web', request: 'Build a habit tracker' }));
  const after = labels(nextStepChips({ files: habitProject, language: 'web', request: 'Add streak reminders to every habit' }));
  assert.notDeepEqual(before, after);
});

test('an open preview problem comes first, then the missing feature, then polish', () => {
  const chips = nextStepChips({
    files: habitProject,
    language: 'web',
    request: 'Build a habit tracker',
    problems: [{ kind: 'error', text: 'ReferenceError: render is not defined' }],
  });
  assert.equal(chips[0].label, 'Fix the preview problems');
  assert.match(chips[0].prompt, /render is not defined/);
  assert.equal(chips[1].label, 'Save habits between visits');
});

test('a used chip is not shown again', () => {
  const chips = nextStepChips({ files: habitProject, language: 'web', request: 'Build a habit tracker', dismissed: ['Save habits between visits'] });
  assert.ok(!labels(chips).includes('Save habits between visits'));
  assert.equal(chips.length, 3);
});

test('chips are unique and never more than three', () => {
  const chips = nextStepChips({ files: budgetProject, language: 'web', request: 'Build a budget app', limit: 3 });
  assert.equal(new Set(labels(chips)).size, chips.length);
  assert.ok(chips.length <= 3);
});

test('a source-only project gets code chips, not preview wording', () => {
  const chips = nextStepChips({ files: { 'main.py': 'def main():\n    pass' }, language: 'python', request: 'Build a renaming script' });
  assert.equal(chips[0].label, 'Add tests for the main functions');
  assert.ok(labels(chips).every((label) => !/preview|layout on phones/i.test(label)));
});

test('generating the chips never shows an error: bad input falls back to sensible defaults', () => {
  for (const input of [undefined, null, {}, { files: null, language: 'unknown' }, { problems: 'nope' }]) {
    const chips = safeNextStepChips(input);
    assert.equal(chips.length, 3);
    assert.ok(chips.every((chip) => typeof chip.label === 'string' && chip.label && typeof chip.prompt === 'string'));
  }
});

test('Builder shows the chips only when a build is finished, and a click fills the prompt', () => {
  assert.match(builder, /const nextSteps = useMemo\(\(\) => \{/);
  assert.match(builder, /if \(busy \|\| !last \|\| last\.status !== 'done' \|\| last\.responseOnly \|\| !last\.changed\?\.length\) return \[\];/);
  assert.match(builder, /return safeNextStepChips\(\{ files, language, request: last\.text, history, problems: previewIssues, dismissed: nextDismissed \}\);/);
  assert.match(builder, /\}, \[busy, last, files, language, history, previewIssues, nextDismissed\]\);/);
  assert.match(builder, /setNextDismissed\(\(known\) => \(known\.includes\(chip\.label\) \? known : \[\.\.\.known, chip\.label\]\)\); pick\(chip\.prompt\);/);
  assert.match(builder, /\{nextSteps\.map\(\(chip\) => <button key=\{chip\.id\} className="builder-next-step"/);
});
