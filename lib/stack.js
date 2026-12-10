// SYNTHCODE stack choice: which project format fits a request, and why.
// The stack is chosen once per project and kept for the follow-ups.
// Only Web and TypeScript run in the preview; every other stack is source-only.
export const STACK_LABELS = Object.freeze({
  web: 'Web',
  typescript: 'TypeScript',
  next: 'Next.js',
  backend: 'Node.js backend',
  python: 'Python',
  rust: 'Rust',
  go: 'Go',
  cpp: 'C++',
});

export const PREVIEW_STACKS = Object.freeze(['web', 'typescript']);

export function isPreviewStack(stack) {
  return PREVIEW_STACKS.includes(stack);
}

export function stackLabel(stack) {
  return STACK_LABELS[stack] || 'Web';
}

// A language or framework the user names. Exact names only, so an ordinary word never switches the stack.
const NAMED = [
  ['next', /\bnext(?:\.js|js)\b/i],
  ['typescript', /\btypescript\b/i],
  ['python', /\bpython3?\b/i],
  ['rust', /\brust\b/i],
  ['go', /\bgolang\b|\bgo (?:program|module|service|package|binary)\b/i],
  ['cpp', /\bc\+\+|\bcpp\b/i],
  ['backend', /\bnode(?:\.js|js)\b|\bexpress\b/i],
  ['web', /\bhtml\b|\bcss\b|\bjavascript\b|\bvanilla js\b|\bplain js\b/i],
];

// "in Python", "use TypeScript", "rewrite it in Go": a request that chooses the stack.
const CHOICE_CUE = /\b(?:in|with|using|use|as|make it|build it|write it|rewrite|convert|switch(?: it)? to|change(?: it)? to|go with)\b/i;

function hasChoiceCue(request) {
  return CHOICE_CUE.test(String(request || ''));
}

// strict: only count a language the request clearly chooses, not one it only mentions.
export function namedStack(request, { strict = false } = {}) {
  const text = String(request || '');
  if (!text) return '';
  if (strict && !hasChoiceCue(text)) return '';
  for (const [stack, pattern] of NAMED) if (pattern.test(text)) return stack;
  return '';
}

const SERVER_APP = /\b(?:full[- ]?stack|multi[- ]?page|routing|router|server[- ]?side|api|apis|authentication|login|log in|sign[- ]?up|accounts?|database|backend|saas|admin panel|cms|e-?commerce|checkout|payments?|orders?|real[- ]?time|websockets?|user data)\b/i;
const SCRIPT_TASK = /\b(?:cli|command[- ]line|terminal|script|automation|scraper|cron|batch|csv|data|analytics|pandas|numpy|machine learning|ml|report)\b/i;
const NATIVE_TASK = /\b(?:embedded|kernel|game engine|native|cmake|graphics|driver)\b/i;
const SYSTEMS_TASK = /\b(?:systems? programming|memory[- ]safe|performance[- ]critical|compiler|interpreter|parser)\b/i;
const NETWORK_TASK = /\b(?:network (?:service|daemon|server)|concurrent|concurrency|high[- ]load)\b/i;

const REASONS = Object.freeze({
  web: 'a small browser page needs no server',
  typescript: 'a browser project with TypeScript',
  next: 'a full web app needs pages, routing or server logic',
  backend: 'the request needs an API server',
  python: 'the task fits a Python script or command-line tool',
  rust: 'the task needs Rust speed or memory safety',
  go: 'the task needs a Go network service',
  cpp: 'the task needs native C++ code',
});

export function stackReasonFor(stack) {
  return REASONS[stack] || REASONS.web;
}

// The best-fit stack for a request that does not name one.
export function autoStack(request) {
  const text = String(request || '');
  if (/\bnext\.?js\b/i.test(text) || SERVER_APP.test(text)) return { stack: 'next', reason: REASONS.next };
  if (NATIVE_TASK.test(text)) return { stack: 'cpp', reason: REASONS.cpp };
  if (SYSTEMS_TASK.test(text)) return { stack: 'rust', reason: REASONS.rust };
  if (NETWORK_TASK.test(text)) return { stack: 'go', reason: REASONS.go };
  if (SCRIPT_TASK.test(text)) return { stack: 'python', reason: REASONS.python };
  return { stack: 'web', reason: REASONS.web };
}

// One decision for a project: a stack the user names wins, then the stack already in use,
// then the saved preference, then SYNTH's own best fit.
// Returns { stack, reason, source: 'request' | 'current' | 'settings' | 'auto', kept }.
export function resolveStack({ current = 'auto', preference = 'auto', request = '' } = {}) {
  const keeping = Boolean(current) && current !== 'auto';
  const named = namedStack(request, { strict: keeping });
  if (named && named !== current) return { stack: named, reason: stackReasonFor(named), source: 'request', kept: false };
  if (keeping) return { stack: current, reason: stackReasonFor(current), source: 'current', kept: true };
  if (preference !== 'auto') return { stack: preference, reason: stackReasonFor(preference), source: 'settings', kept: false };
  const auto = autoStack(request);
  return { stack: auto.stack, reason: auto.reason, source: 'auto', kept: false };
}

// One short line that tells the user which stack was chosen and why. Empty when there is nothing to say.
export function describeChoice({ stack = 'web', source = 'auto' } = {}) {
  const label = stackLabel(stack);
  if (source === 'request') return `Using ${label}, as you asked.`;
  if (source === 'settings') return `Using ${label} from your Settings.`;
  if (source === 'current' || source === 'explicit') return '';
  return `Chose ${label}: ${stackReasonFor(stack)}.`;
}

// The state shown instead of a blank preview for a project that SYNTHCODE cannot run here.
export const SOURCE_ONLY_LABEL = 'Source only — not previewed here';

export function sourceOnlySummary(stack) {
  return `${stackLabel(stack)} files are generated as source. SYNTHCODE does not build or run them in the browser preview. Open the file tree, follow the local run guide, or ask for a browser-preview version.`;
}
