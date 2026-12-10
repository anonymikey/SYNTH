// SYNTHCODE "Good next steps": three short chips that follow the project and the last request.
// Pure functions: the same project and request always give the same chips.
const MAX = 3;

const clip = (text, n = 120) => {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};

// A chip is skipped when it is already done (the code shows it) or already asked for (the request text shows it).
const chip = (id, label, prompt, keys, done = () => false) => ({ id, label, prompt, keys, done });

const PROJECT_TYPES = [
  {
    id: 'habit',
    match: /\bhabits?\b|\bstreaks?\b/i,
    chips: [
      chip('save', 'Save habits between visits', 'Save the habits and their check-ins in localStorage so they stay after a page reload.', ['save', 'persist', 'localstorage', 'storage'], (code) => /localstorage|indexeddb/i.test(code)),
      chip('remind', 'Add streak reminders', 'Add a daily reminder for each habit and show the current streak next to it.', ['remind', 'streak'], (code) => /notification|remind|streak/i.test(code)),
      chip('history', 'Add a 30-day history grid', 'Add a 30-day history grid for each habit so past days are easy to scan.', ['history', 'grid', 'calendar'], (code) => /calendar|history|heatmap/i.test(code)),
    ],
  },
  {
    id: 'todo',
    match: /\bto-?do\b|\btasks? list\b|\bchecklist\b/i,
    chips: [
      chip('save', 'Save tasks between visits', 'Save the tasks in localStorage so they stay after a page reload.', ['save', 'persist', 'localstorage', 'storage'], (code) => /localstorage|indexeddb/i.test(code)),
      chip('filter', 'Add done and open filters', 'Add filters for open, done and all tasks, with a count for each one.', ['filter'], (code) => /filter/i.test(code)),
      chip('due', 'Add due dates', 'Add an optional due date to each task and mark the late ones.', ['due date', 'deadline'], (code) => /due|deadline/i.test(code)),
    ],
  },
  {
    id: 'timer',
    match: /\bpomodoro\b|\btimer\b|\bcountdown\b/i,
    chips: [
      chip('save', 'Remember the last session', 'Save the timer settings and the sessions in localStorage so they stay after a reload.', ['save', 'persist', 'localstorage', 'storage'], (code) => /localstorage|indexeddb/i.test(code)),
      chip('desktop', 'Add a break reminder', 'Add a break reminder with a short message when a work session ends.', ['remind', 'break'], (code) => /notification|remind|break/i.test(code)),
      chip('stats', 'Show a session summary', 'Show a small summary of today’s sessions and total focus time.', ['summary', 'stats', 'total'], (code) => /summary|total|stats/i.test(code)),
    ],
  },
  {
    id: 'budget',
    match: /\bbudget\b|\bexpenses?\b|\bspending\b|\bfinance/i,
    chips: [
      chip('save', 'Save entries between visits', 'Save the budget entries in localStorage so they stay after a page reload.', ['save', 'persist', 'localstorage', 'storage'], (code) => /localstorage|indexeddb/i.test(code)),
      chip('chart', 'Add a spending chart', 'Add a simple bar chart of spending by category, drawn with HTML and CSS.', ['chart', 'graph'], (code) => /chart|graph|canvas|<svg/i.test(code)),
      chip('export', 'Export the entries as CSV', 'Add a CSV export button for the budget entries.', ['export', 'csv', 'download'], (code) => /csv|export|download/i.test(code)),
    ],
  },
  {
    id: 'notes',
    match: /\bnotes?\b|\bnotebook\b|\bjournal\b/i,
    chips: [
      chip('save', 'Save notes between visits', 'Save the notes in localStorage so they stay after a page reload.', ['save', 'persist', 'localstorage', 'storage'], (code) => /localstorage|indexeddb/i.test(code)),
      chip('search', 'Add note search', 'Add a search box that filters the notes as you type.', ['search'], (code) => /search|filter/i.test(code)),
      chip('delete', 'Add delete with undo', 'Add a delete button for each note, with an undo step.', ['delete', 'undo'], (code) => /undo|delete/i.test(code)),
    ],
  },
  {
    id: 'kanban',
    match: /\bkanban\b|\bboard\b|\bcolumns?\b/i,
    chips: [
      chip('save', 'Save the board between visits', 'Save the board and its cards in localStorage so they stay after a page reload.', ['save', 'persist', 'localstorage', 'storage'], (code) => /localstorage|indexeddb/i.test(code)),
      chip('move', 'Add move buttons for cards', 'Add keyboard-friendly buttons to move a card between columns.', ['move', 'drag'], (code) => /drag|move/i.test(code)),
      chip('count', 'Show a count in each column', 'Show the number of cards at the top of each column.', ['count', 'total'], (code) => /count|total|length/i.test(code)),
    ],
  },
  {
    id: 'shop',
    match: /\bshop\b|\bstore\b|\bcart\b|\bproducts?\b/i,
    chips: [
      chip('cart', 'Keep the cart between visits', 'Save the cart in localStorage so it stays after a page reload.', ['save', 'persist', 'localstorage', 'storage'], (code) => /localstorage|indexeddb/i.test(code)),
      chip('total', 'Show the order total', 'Show the item count and the order total in the cart.', ['total', 'price'], (code) => /total|subtotal/i.test(code)),
      chip('filter', 'Add category filters', 'Add category filters for the product list.', ['filter', 'category'], (code) => /filter|category/i.test(code)),
    ],
  },
  {
    id: 'landing',
    match: /\blanding page\b|\bhomepage\b|\bportfolio\b|\bwebsite\b|\bsite\b/i,
    chips: [
      chip('contact', 'Add a working contact form', 'Add a contact form with clear labels and a success message after submit.', ['contact', 'form'], (code) => /<form|contact/i.test(code)),
      chip('nav', 'Add a simple navigation bar', 'Add a navigation bar with links to each section that works on phones.', ['nav'], (code) => /<nav|navbar|navigation/i.test(code)),
      chip('seo', 'Add a clear page title and summary', 'Add a descriptive page title, description and social preview text.', ['title', 'description', 'seo'], (code) => /<meta name="description"/i.test(code)),
    ],
  },
  {
    id: 'game',
    match: /\bgame\b|\bscore\b|\barcade\b|\bpuzzle\b/i,
    chips: [
      chip('best', 'Save the best score', 'Save the best score in localStorage and show it on the start screen.', ['save', 'best', 'high score'], (code) => /localstorage|highscore|best/i.test(code)),
      chip('keys', 'Add keyboard controls', 'Add arrow-key and space controls, and show them on screen.', ['keyboard', 'keys'], (code) => /keydown|keyup/i.test(code)),
      chip('difficulty', 'Add a difficulty setting', 'Add an easy, normal and hard setting that changes the speed.', ['difficulty'], (code) => /difficult|level/i.test(code)),
    ],
  },
  {
    id: 'chat',
    match: /\bchat\b|\bmessages?\b|\bmessenger\b/i,
    chips: [
      chip('save', 'Keep the messages between visits', 'Save the messages in localStorage so they stay after a page reload.', ['save', 'persist', 'localstorage', 'storage'], (code) => /localstorage|indexeddb/i.test(code)),
      chip('time', 'Add a time to each message', 'Show the time next to each message.', ['time', 'timestamp'], (code) => /time|date/i.test(code)),
      chip('empty', 'Add an empty state', 'Show a short welcome message when there are no messages yet.', ['empty'], (code) => /empty/i.test(code)),
    ],
  },
];

const POLISH = [
  chip('phones', 'Make the layout work on phones', 'Make the layout work well on a 390 pixel wide phone screen without sideways scrolling.', ['phone', 'mobile', 'responsive'], (code) => /@media/i.test(code)),
  chip('a11y', 'Improve keyboard and screen-reader support', 'Improve keyboard focus, labels and screen-reader support on every control.', ['keyboard', 'accessib', 'screen reader'], (code) => /aria-|role="/i.test(code)),
  chip('theme', 'Add a light and dark theme', 'Add a light and dark theme that follows the system setting.', ['theme', 'dark mode'], (code) => /prefers-color-scheme|data-theme/i.test(code)),
];

const SOURCE_CHIPS = {
  python: [
    chip('tests', 'Add tests for the main functions', 'Add tests for the main functions in this Python project and a command to run them.', ['test'], (code) => /test_|unittest|pytest/i.test(code)),
    chip('args', 'Add command-line options', 'Add command-line options so the tool can run with different inputs.', ['argparse', 'options', 'cli'], (code) => /argparse|sys\.argv/i.test(code)),
    chip('errors', 'Improve error handling', 'Improve error handling and print clear messages for bad input.', ['error'], (code) => /try:|except/i.test(code)),
  ],
  rust: [
    chip('tests', 'Add unit tests', 'Add unit tests for the main functions in this Rust project.', ['test'], (code) => /#\[test\]/i.test(code)),
    chip('errors', 'Return clear errors', 'Return clear errors instead of panicking on bad input.', ['error'], (code) => /Result<|anyhow|thiserror/i.test(code)),
    chip('cli', 'Add command-line options', 'Add command-line options so the tool can take input paths and flags.', ['cli', 'options'], (code) => /clap|args\(\)/i.test(code)),
  ],
  go: [
    chip('tests', 'Add Go tests', 'Add table-driven tests for the main functions in this Go module.', ['test'], (code) => /func Test/i.test(code)),
    chip('errors', 'Return clear errors', 'Return clear errors and a non-zero exit code on bad input.', ['error'], (code) => /errors\.New|fmt\.Errorf/i.test(code)),
    chip('health', 'Add a health endpoint', 'Add a health endpoint that reports the service state.', ['health'], (code) => /\/health/i.test(code)),
  ],
  cpp: [
    chip('tests', 'Add tests for the core logic', 'Add a small test target for the core logic in CMake.', ['test'], (code) => /enable_testing|add_test/i.test(code)),
    chip('errors', 'Handle bad input', 'Handle bad input and print a clear message instead of crashing.', ['error'], (code) => /try|catch|throw/i.test(code)),
    chip('readme', 'Add build examples', 'Add a short build example with CMake to the README.', ['build example'], (code) => /cmake --build/i.test(code)),
  ],
  next: [
    chip('data', 'Add server data loading', 'Add a server component that loads the data on the server.', ['server component', 'load'], (code) => /async function Page|generateStaticParams|fetch\(/i.test(code)),
    chip('auth', 'Add a sign-in page', 'Add a sign-in page and keep the session on the server.', ['sign in', 'login', 'auth'], (code) => /auth|signin|login/i.test(code)),
    chip('env', 'Document the environment variables', 'Document every environment variable the app needs in the README and .env.example.', ['.env', 'environment variable'], (code) => /\.env\.example/i.test(code)),
  ],
  backend: [
    chip('health', 'Add a health endpoint', 'Add a health endpoint that reports the service state.', ['health'], (code) => /\/health/i.test(code)),
    chip('validate', 'Validate request bodies', 'Validate request bodies and return clear error responses.', ['validate', 'validation'], (code) => /validat/i.test(code)),
    chip('tests', 'Add API tests', 'Add a small test suite for the API routes.', ['test'], (code) => /describe\(|it\(|test\(/i.test(code)),
  ],
};

const DEFAULTS = {
  browser: [
    chip('save', 'Save the data between visits', 'Save the user data in localStorage so it stays after a page reload.', ['save', 'persist', 'localstorage', 'storage'], (code) => /localstorage|indexeddb/i.test(code)),
    chip('phones', 'Make the layout work on phones', 'Make the layout work well on a 390 pixel wide phone screen without sideways scrolling.', ['phone', 'mobile', 'responsive'], (code) => /@media/i.test(code)),
    chip('a11y', 'Improve keyboard and screen-reader support', 'Improve keyboard focus, labels and screen-reader support on every control.', ['keyboard', 'accessib', 'screen reader'], (code) => /aria-|role="/i.test(code)),
  ],
  source: SOURCE_CHIPS.backend,
};

const words = (request) => String(request || '').toLowerCase();

function requestedBefore(chipValue, asked) {
  const keys = chipValue.keys.map((key) => key.toLowerCase());
  return keys.some((key) => asked.includes(key));
}

// files: the project. language: the stack in use. request: the last request.
// history: earlier { text } entries. problems: the preview reports that are still open.
// dismissed: chips the user already used. limit: how many chips to show.
export function nextStepChips({ files = {}, language = 'web', request = '', history = [], problems = [], dismissed = [], limit = MAX } = {}) {
  const code = Object.values(files || {}).join('\n');
  const asked = [
    ...(Array.isArray(history) ? history.map((entry) => words(typeof entry === 'string' ? entry : entry?.text)) : []),
    words(request),
  ].join(' \n ');
  const taken = new Set((Array.isArray(dismissed) ? dismissed : []).map((text) => String(text).toLowerCase()));
  const out = [];
  const add = (item) => {
    if (!item || out.length >= limit) return;
    if (taken.has(item.label.toLowerCase()) || out.some((known) => known.id === item.id || known.label === item.label)) return;
    out.push(item);
  };

  if (Array.isArray(problems) && problems.length) {
    const lines = problems.slice(0, 5).map((problem) => `- ${clip(typeof problem === 'string' ? problem : problem?.text, 160)}`).filter((line) => line !== '- ');
    add({
      id: 'fix-preview',
      label: 'Fix the preview problems',
      prompt: `Fix the cause of these preview problems and keep everything that already works:\n${lines.join('\n')}`,
    });
  }

  const source = language !== 'web' && language !== 'typescript';
  const type = source ? null : PROJECT_TYPES.find((entry) => entry.match.test(code) || entry.match.test(asked));
  const typeChips = type ? type.chips : [];
  const sourceChips = SOURCE_CHIPS[language] || DEFAULTS.source;
  const polish = source ? [] : POLISH;
  const core = (value) => !value.done(code) && !requestedBefore(value, asked);

  // 1. Missing core feature of this project type.
  for (const value of typeChips) add(core(value) ? value : null);
  // 2. Missing core feature for a source-only stack.
  for (const value of sourceChips) add(core(value) ? value : null);
  // 3. Polish, but only after the core features above.
  for (const value of polish) add(core(value) ? value : null);
  // 4. Other features of this project type.
  for (const value of typeChips) add(value);
  // 5. Sensible defaults for this kind of project, without an error.
  const fallback = source ? DEFAULTS.source : DEFAULTS.browser;
  for (const value of fallback) add(value);

  return out.slice(0, limit).map((value) => ({ id: value.id, label: value.label, prompt: value.prompt }));
}

// Never throw at the call site: a suggestion list is optional.
export function safeNextStepChips(input) {
  try {
    const chips = nextStepChips(input);
    if (chips.length) return chips;
  } catch {}
  const source = input?.language && input.language !== 'web' && input.language !== 'typescript';
  return (source ? DEFAULTS.source : DEFAULTS.browser).slice(0, MAX).map((value) => ({ id: value.id, label: value.label, prompt: value.prompt }));
}
