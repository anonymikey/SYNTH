import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMMAND_LIMITS,
  collectPluginCommands,
  commandPalette,
  expandPluginCommand,
  parseCommandText,
} from '../lib/plugin-commands.js';

const plugins = [
  {
    name: 'expense-kit',
    displayName: 'Expense Kit',
    enabled: true,
    components: {
      commands: [
        { name: 'monthly', description: 'Make the monthly report', body: 'Build the monthly report from the receipts.' },
        { name: 'Not A Name', body: 'bad' },
        { name: 'empty', body: '   ' },
      ],
    },
  },
  { name: 'off-kit', displayName: 'Off Kit', enabled: false, components: { commands: [{ name: 'hidden', body: 'no' }] } },
  { name: 'no-components', enabled: true },
];

test('commands come from enabled plugins only, with a plugin-scoped id', () => {
  const commands = collectPluginCommands(plugins);
  assert.deepEqual(commands.map((command) => command.id), ['expense-kit:monthly']);
  assert.equal(commands[0].pluginDisplayName, 'Expense Kit');
  assert.equal(commands[0].description, 'Make the monthly report');
  assert.deepEqual(collectPluginCommands([]), []);
  assert.deepEqual(collectPluginCommands(null), []);
});

test('a typed /plugin:command is read into its parts', () => {
  assert.deepEqual(parseCommandText('/expense-kit:monthly for June'), {
    plugin: 'expense-kit',
    name: 'monthly',
    rest: 'for June',
  });
  assert.deepEqual(parseCommandText('/expense-kit:monthly'), { plugin: 'expense-kit', name: 'monthly', rest: '' });
  assert.equal(parseCommandText('/expense-kit'), null);
  assert.equal(parseCommandText('expense-kit:monthly'), null);
  assert.equal(parseCommandText('/expense-kit:monthly\nsecond line'), null);
});

test('a command expands to its stored body and keeps the rest of the request', () => {
  const commands = collectPluginCommands(plugins);
  const plan = expandPluginCommand({ commands, text: '/expense-kit:monthly for June' });
  assert.deepEqual(plan.used, ['expense-kit:monthly']);
  assert.match(plan.text, /reference only/);
  assert.match(plan.text, /Build the monthly report from the receipts\./);
  assert.match(plan.text, /for June/);

  const bare = expandPluginCommand({ commands, text: '/expense-kit:monthly' });
  assert.doesNotMatch(bare.text, /User's request for this command/);

  const missing = expandPluginCommand({ commands, text: '/other-kit:monthly now' });
  assert.deepEqual(missing.used, []);
  assert.equal(missing.unknown, 'other-kit:monthly');
  assert.equal(missing.text, '/other-kit:monthly now', 'an unknown command is sent as typed');

  const plain = expandPluginCommand({ commands, text: 'make a page' });
  assert.equal(plain.text, 'make a page');
  assert.deepEqual(plain.used, []);
});

test('the palette lists matching commands only while one word is typed', () => {
  const commands = collectPluginCommands(plugins);
  assert.equal(commandPalette({ commands, prompt: '/' }).items.length, 1);
  assert.equal(commandPalette({ commands, prompt: '/exp' }).items[0].insert, '/expense-kit:monthly ');
  assert.equal(commandPalette({ commands, prompt: '/expense-kit:m' }).items.length, 1);
  assert.equal(commandPalette({ commands, prompt: '/nope' }).items.length, 0);
  assert.equal(commandPalette({ commands, prompt: '/expense-kit:monthly now' }).items.length, 0);
  assert.equal(commandPalette({ commands, prompt: 'make a page' }).items.length, 0);
});

test('the palette stops at the item limit', () => {
  const many = [{
    name: 'kit',
    displayName: 'Kit',
    enabled: true,
    components: { commands: Array.from({ length: 10 }, (_, index) => ({ name: `run-${index}`, body: 'go' })) },
  }];
  const commands = collectPluginCommands(many);
  assert.equal(commandPalette({ commands: commands.map((command) => ({ ...command, id: `kit:${command.name}` })), prompt: '/' }).items.length, COMMAND_LIMITS.items);
  assert.equal(commandPalette({ commands, prompt: '/', limit: 2 }).items.length, 2);
});
