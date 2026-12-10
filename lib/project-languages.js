// SYNTHCODE project modes that generate downloadable source without compiling or executing it.
export const SOURCE_PROJECTS = Object.freeze({
  python: {
    label: 'Python',
    files: 'a Python source file such as main.py, plus README.md with the local run command; include pyproject.toml or requirements.txt when project metadata or dependencies need it',
    prompt: 'Create the requested Python project. Put its entry point in main.py (or a clearly named .py file when the requested structure requires it). Prefer the standard library unless the request needs a package. Add pyproject.toml or requirements.txt when dependencies or project metadata require them. Include a README.md with the Python version range you intend and exact local install/run/test commands. Do not claim those commands were run.',
    validate: (files) => Object.keys(files).some((path) => /\.py$/i.test(path)) || 'Include at least one .py source file.',
  },
  rust: {
    label: 'Rust',
    files: 'Cargo.toml, at least one .rs source file, and README.md with local Cargo commands',
    prompt: 'Create a conventional Cargo project with Cargo.toml and its Rust source under src/ (usually src/main.rs for an executable, or src/lib.rs for a library). Prefer the standard library unless the request needs a crate. Include README.md with exact local cargo check/build/run/test commands appropriate to the project. Do not claim those commands were run.',
    validate: (files) => (Object.hasOwn(files, 'Cargo.toml') && Object.keys(files).some((path) => /\.rs$/i.test(path))) || 'Include Cargo.toml and at least one .rs source file.',
  },
  go: {
    label: 'Go',
    files: 'go.mod, at least one .go source file, and README.md with local Go commands',
    prompt: 'Create a conventional Go module with go.mod and a Go source file (usually main.go). Use a clear module path and a Go language version compatible with the features you use. Prefer the standard library unless the request needs a module. Include README.md with exact local go build/run/test commands. Do not claim those commands were run.',
    validate: (files) => (Object.hasOwn(files, 'go.mod') && Object.keys(files).some((path) => /\.go$/i.test(path))) || 'Include go.mod and at least one .go source file.',
  },
  cpp: {
    label: 'C++',
    files: 'CMakeLists.txt, at least one .cpp/.cc/.cxx source file, and README.md with local build/run commands',
    prompt: 'Create a conventional C++ project using C++17 or newer, with CMakeLists.txt and implementation source under src/ (usually src/main.cpp). Keep dependencies minimal unless the request needs them. Include README.md with exact local configure/build/run commands. Do not claim those commands were run.',
    validate: (files) => (Object.hasOwn(files, 'CMakeLists.txt') && Object.keys(files).some((path) => /\.(?:cpp|cc|cxx)$/i.test(path))) || 'Include CMakeLists.txt and at least one .cpp, .cc, or .cxx source file.',
  },
  backend: {
    label: 'Node.js backend',
    files: 'package.json with a start script, server.js, and README.md with local install/run instructions',
    prompt: 'Create a Node.js backend starter with package.json, server.js, and README.md. Prefer Node.js built-in modules and no dependency unless the request needs a framework; if you add a dependency, declare it in package.json and document npm install. Include a health endpoint and the API behavior the user requested. Add a start script that runs server.js and exact local setup/run instructions. Use placeholder environment-variable names only; never include real secrets. If the request includes a browser UI, create a complete HTML page with embedded CSS and follow SYNTHCODE\'s Web presentation standard; do not invent a UI for an API-only project. This project is generated as source only and will not be run or deployed by SYNTHCODE. Do not claim it was run.',
    validate: (files) => {
      if (!Object.hasOwn(files, 'server.js')) return 'Include server.js as the backend entry point.';
      if (!Object.hasOwn(files, 'package.json')) return 'Include package.json with a start script.';
      let manifest;
      try { manifest = JSON.parse(files['package.json']); } catch { return 'Use valid JSON in package.json.'; }
      if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return 'Use a JSON object in package.json.';
      if (!manifest.scripts || typeof manifest.scripts.start !== 'string' || !manifest.scripts.start.trim()) return 'Add a start script to package.json.';
      return true;
    },
  },
  next: {
    label: 'Next.js',
    files: 'package.json with next, react and react-dom and a dev script, tsconfig.json, app/ page files (or pages/), and README.md with local install and dev commands',
    prompt: 'Create a conventional Next.js App Router project in TypeScript: package.json with dependencies next, react and react-dom and the scripts dev, build and start; tsconfig.json; app/layout.tsx; app/page.tsx; and the routes, components and server logic the request needs. Declare every dependency you use. Include README.md with the exact local npm install and npm run dev commands. This project is generated as source only and will not be built or run by SYNTHCODE. Do not claim it was run.',
    validate: (files) => {
      if (!Object.hasOwn(files, 'package.json')) return 'Include package.json with the next dependency and a dev script.';
      if (!Object.hasOwn(files, 'tsconfig.json')) return 'Include tsconfig.json for the Next.js project.';
      let manifest;
      try { manifest = JSON.parse(files['package.json']); } catch { return 'Use valid JSON in package.json.'; }
      if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return 'Use a JSON object in package.json.';
      const dependencies = { ...(manifest.dependencies || {}), ...(manifest.devDependencies || {}) };
      if (!Object.hasOwn(dependencies, 'next')) return 'Add next to the dependencies in package.json.';
      if (!manifest.scripts || typeof manifest.scripts.dev !== 'string' || !manifest.scripts.dev.trim()) return 'Add a dev script to package.json.';
      const hasPage = Object.keys(files).some((path) => /^(?:src\/)?app\/(?:.+\/)?page\.(?:tsx|jsx|ts|js)$/i.test(path) || /^(?:src\/)?pages\/.+\.(?:tsx|jsx|ts|js)$/i.test(path));
      if (!hasPage) return 'Include at least one page such as app/page.tsx.';
      return true;
    },
  },
});

export const LANGUAGE_OPTIONS = Object.freeze([
  { value: 'auto', label: 'Auto (recommended)' },
  { value: 'web', label: 'Web (HTML, CSS & JavaScript)' },
  { value: 'typescript', label: 'TypeScript (browser preview)' },
  ...Object.entries(SOURCE_PROJECTS).map(([value, project]) => ({ value, label: project.label })),
]);

const SUPPORTED_PROJECT_MODES = new Set(LANGUAGE_OPTIONS.filter(({ value }) => value !== 'auto').map(({ value }) => value));

export function normalizeLanguagePreference(value) {
  return LANGUAGE_OPTIONS.some((option) => option.value === value) ? value : 'auto';
}

export const SOURCE_ONLY_NOTICE = 'Source export only. SYNTHCODE does not compile, test, run, or deploy these files. Download the project and follow its README in your own environment.';

export const WEB_PROJECT_VISUAL_GUIDANCE = `Web-page presentation standard (apply only when the requested project includes a browser-facing page):
- For every newly generated Web project, create a complete, self-contained HTML document (usually index.html) with <!doctype html>, an <html lang="..."> root, <head> and <body>, <meta charset="utf-8">, a descriptive <title>, and <meta name="viewport" content="width=device-width, initial-scale=1">.
- Embed the page's CSS in a <style> block in the HTML. Never output unstyled or browser-default HTML, and do not use a separate/external stylesheet for a new standalone page. A small interaction can use inline JavaScript; a larger one may use a relative local script file.
- Use a modern system font stack (for example, Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif), a cohesive palette expressed as CSS custom properties, a responsive mobile-first layout, readable line lengths, and sensible consistent spacing.
- Deliberately style headings and every button, card, form control, and other interface element the page uses. Include clear hover/focus/disabled states where relevant; keep keyboard focus visible and never use color alone to convey meaning.
- Meet WCAG AA text contrast: at least 4.5:1 for normal text and 3:1 for large text. Use semantic HTML and accessible labels.
- For existing non-GitHub projects, preserve established component, theme, and stylesheet organization while maintaining the same visual and accessibility quality. Do not rewrite unrelated files to force a single-file layout.
- Do not invent a browser UI for a server-only, library, or command-line request. Do not add unnecessary external CSS, downloaded fonts, dependencies, or build tools.`;

export function withWebProjectVisualGuidance(systemPrompt, { existingRepository = false } = {}) {
  const base = String(systemPrompt || '');
  if (existingRepository) return base;
  return `${base}\n\n${WEB_PROJECT_VISUAL_GUIDANCE}`;
}

const WEB_LABELS = Object.freeze({ web: 'Web', typescript: 'TypeScript' });

export function isSourceOnlyLanguage(language) {
  return Object.hasOwn(SOURCE_PROJECTS, language);
}

export function languageLabel(language) {
  if (language === 'auto') return 'Auto';
  return SOURCE_PROJECTS[language]?.label || WEB_LABELS[language] || 'Web';
}

export function languageSelectTitle(language) {
  if (language === 'auto') return 'For a new project, SYNTHCODE chooses one supported mode based on your request.';
  if (language === 'typescript') return 'TypeScript is transpiled for browser preview without full type-checking or package imports.';
  if (isSourceOnlyLanguage(language)) return `${languageLabel(language)} project files are source-only; SYNTHCODE does not compile, test, run, or deploy them.`;
  return 'Web projects preview supported browser code in the sandboxed frame.';
}

export function languageStatus(language) {
  if (language === 'auto') return 'Auto chooses a project mode';
  if (language === 'typescript') return 'TypeScript transpiles for preview';
  if (isSourceOnlyLanguage(language)) return `${languageLabel(language)} source export only`;
  return 'Enter to build';
}

export function sourceProjectPrompt(language) {
  const project = SOURCE_PROJECTS[language];
  if (!project) return '';
  return [
    `You are SYNTHCODE, a coding agent that generates downloadable ${project.label} project files.`,
    'Reply with one short sentence, then every file you create or change in its own Markdown fenced code block. Put file=relative/path in each opening fence.',
    '',
    'Rules:',
    `- ${project.prompt}`,
    `- Include these project files: ${project.files}. For a new project, include the README and all essential build/dependency manifests. For an existing project, return only changed or added files with their complete contents.`,
    '- SYNTHCODE only generates and exports these files. Do not say or imply that it installed dependencies, compiled, type-checked, tested, executed, hosted, or deployed the project.',
    '- Do not include real credentials, API keys, or private data. Use documented placeholders for configuration.',
    '- Keep files text-based and use explicit file paths in every code fence. A delete fence block must list the path to remove.',
    '- When an image is provided, describe any image-dependent behavior in source; do not claim that server-side or native execution occurred.',
  ].join('\n');
}

export function sourceProjectRetry(language) {
  const project = SOURCE_PROJECTS[language];
  if (!project) return '';
  const browserRequirement = language === 'backend' ? ' If the requested project includes a browser UI, keep its HTML complete and its CSS embedded in a <style> block, and follow the Web-page presentation standard already provided.' : '';
  return `\n\nIMPORTANT: Return one short sentence followed by complete, path-named file blocks. The project is incomplete until it contains ${project.files}. Keep the requested output source-only; do not claim it was built, tested, or run.${browserRequirement}`;
}

export function autoProjectPrompt() {
  const sourceModeRules = Object.entries(SOURCE_PROJECTS)
    .map(([mode, project]) => `- ${mode}: ${project.prompt} Required files: ${project.files}.`)
    .join('\n');
  return [
    'You are SYNTHCODE, a coding agent that chooses one suitable project format and generates its files.',
    'Choose exactly one best-fit mode from web, typescript, next, python, rust, go, cpp, or backend. If the user names a supported language or mode, honor it. For a general visual/browser app, prefer web. Choose typescript only for a TypeScript browser project. Choose next for a full web app that needs pages, routing or server logic; choose backend for a Node.js API server or a small server with static files; choose python for Python-specific scripting, automation, data or science work; go for Go-specific network/concurrent services; rust for Rust-specific systems/performance work; cpp for C++-specific native/low-level work.',
    'For requests needing both a browser UI and a server, choose next when the app needs pages or routing, and backend when it needs only a Node.js API server; include the necessary static/browser files when appropriate. Never return multiple alternative projects.',
    'On the first line output exactly SYNTHCODE_MODE: <mode>, replacing <mode> with one lower-case mode id. Then give one short sentence, followed by each new or changed file in its own fenced code block with file=relative/path on the opening fence and complete contents.',
    'For existing files listed below, return only files that change or are added. To remove a file, use a delete fence and list its path on its own line. Keep the result responsive, accessible, and functional when it is a browser UI; follow the Web-page presentation standard in this request and never output unstyled default HTML.',
    'Mode contracts:',
    '- web: create a small browser app with a complete index.html and its CSS embedded in a <style> block; use plain HTML, CSS and JavaScript without a build step, modules/imports, server, or external images. Add only a relative local script.js when needed. The preview is a sandboxed browser frame with no server.',
    '- typescript: create a complete index.html with CSS embedded in a <style> block, and exactly one plain browser TypeScript file named script.ts. Keep logic in script.ts; do not use JSX/TSX, packages, modules/imports, Node APIs, or a server/build configuration. SYNTHCODE transpiles it for browser preview but does not fully type-check it.',
    sourceModeRules,
    'Next.js, Python, Rust, Go, C++, and backend results are source-only exports. SYNTHCODE does not install dependencies, compile, type-check, test, execute, host, or deploy them. Include a useful README with exact local build/run/test instructions and never claim those commands were run.',
    'Do not include real credentials, API keys, or private data; use placeholders for configuration. When an image is provided, inspect it and follow its visible design without claiming generated source was executed.',
  ].join('\n');
}

export function autoProjectRetry(language = '') {
  if (!SUPPORTED_PROJECT_MODES.has(language)) {
    return '\n\nIMPORTANT: Choose exactly one supported mode, output its exact SYNTHCODE_MODE: <mode> marker as the first line, then provide a short sentence and complete path-named file blocks. Include the essential files and, for source-only modes, a README.md with a local build/run/test command. Do not claim the project was run.';
  }
  const requirement = language === 'typescript'
    ? 'Include a complete index.html with CSS embedded in a <style> block and exactly one plain TypeScript source file named script.ts; use no imports or packages.'
    : language === 'web'
      ? 'Include a complete, self-contained index.html with CSS embedded in a <style> block; use plain browser HTML, CSS and JavaScript.'
      : sourceProjectRetry(language).trim();
  return `\n\nIMPORTANT: Keep your chosen mode as ${language}. Put SYNTHCODE_MODE: ${language} on the first line, then return a short sentence and complete path-named file blocks. ${requirement}`;
}

export function parseProjectMode(response) {
  const firstLine = String(response || '').replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0].trim();
  const match = firstLine.match(/^SYNTHCODE_MODE\s*:\s*([a-z]+)\s*$/i);
  const mode = match?.[1]?.toLowerCase() || '';
  return SUPPORTED_PROJECT_MODES.has(mode) ? mode : '';
}

export function inferProjectMode(files) {
  const fileMap = files && typeof files === 'object' ? files : {};
  const paths = Object.keys(fileMap).map((path) => path.replaceAll('\\', '/').toLowerCase());
  const candidates = new Set();
  if (paths.some((path) => /\.py$/.test(path))) candidates.add('python');
  if (paths.some((path) => /\.rs$/.test(path)) || paths.includes('cargo.toml')) candidates.add('rust');
  if (paths.some((path) => /\.go$/.test(path)) || paths.includes('go.mod')) candidates.add('go');
  if (paths.some((path) => /\.(?:cpp|cc|cxx)$/.test(path)) || paths.includes('cmakelists.txt')) candidates.add('cpp');
  const packageJson = String(fileMap['package.json'] || '');
  const isNext = paths.some((path) => /^next\.config\.(?:js|mjs|ts|mts)$/.test(path))
    || (/"next"\s*:/.test(packageJson) && paths.some((path) => /(?:^|\/)(?:app|pages)\//.test(path)));
  if (isNext) candidates.add('next');
  if (!isNext && (paths.includes('server.js') || paths.some((path) => /(?:^|\/)(?:server|api)\.(?:mjs|cjs)$/.test(path))
    || (paths.includes('package.json') && /"start"\s*:/.test(packageJson) && !paths.some((path) => /(^|\/)index\.html$/.test(path))))) candidates.add('backend');
  if (candidates.size > 1) return '';
  if (candidates.size === 1) return [...candidates][0];
  const hasHtml = paths.some((path) => /\.html$/.test(path));
  const hasTypeScript = paths.some((path) => /\.ts$/.test(path) && !/\.d\.ts$/.test(path));
  if (hasHtml && hasTypeScript) return 'typescript';
  if (hasTypeScript) return 'typescript';
  if (hasHtml) return 'web';
  return '';
}

export function resolveProjectMode(response, files) {
  return parseProjectMode(response) || inferProjectMode(files);
}

export function stripProjectModeMarker(response) {
  const text = String(response || '');
  const firstLine = text.split(/\r?\n/, 1)[0].replace(/^\uFEFF/, '').trim();
  if (!/^SYNTHCODE_MODE\s*:/i.test(firstLine)) return text;
  const newline = text.search(/\r?\n/);
  if (newline < 0) return '';
  return text.slice(newline).replace(/^\r?\n(?:\r?\n)*/, '');
}

const README_RUN_COMMAND = Object.freeze({
  next: /\b(?:npm\s+run\s+dev|next\s+dev|pnpm\s+(?:run\s+)?dev|yarn\s+dev|bun\s+run\s+dev)\b/i,
  python: /\b(?:python3?\s+(?:\S+\.py|-m\s+\S+)|uvicorn\s+\S+|pytest\b)/i,
  rust: /\bcargo\s+(?:run|build|test|check)\b/i,
  go: /\bgo\s+(?:run|build|test)\b/i,
  backend: /\b(?:npm\s+(?:start|run\s+start)|node\s+server\.js)\b/i,
});

function hasLocalInstructions(readme, language) {
  const text = String(readme || '').trim();
  if (text.length < 12) return false;
  if (language !== 'cpp') return README_RUN_COMMAND[language]?.test(text) || false;
  return /(?:g\+\+|clang\+\+)[^\n]*-o\s+\S+/i.test(text)
    || /cmake\s+-S\b[\s\S]*?\bcmake\s+--build\b/i.test(text);
}

export function sourceProjectIssue(files, language) {
  const project = SOURCE_PROJECTS[language];
  if (!project) return '';
  if (!Object.hasOwn(files, 'README.md') || typeof files['README.md'] !== 'string') return 'Include README.md with local setup and build/run instructions.';
  if (!hasLocalInstructions(files['README.md'], language)) return `Add a local ${languageLabel(language)} build/run/test command to README.md.`;
  const result = project.validate(files);
  return result === true ? '' : result;
}

// The local steps a user follows for a source-only project: commands from its README, or a sensible default.
const RUN_HINTS = Object.freeze({
  next: ['npm install', 'npm run dev'],
  python: ['python3 main.py'],
  rust: ['cargo run'],
  go: ['go run .'],
  cpp: ['cmake -S . -B build', 'cmake --build build'],
  backend: ['npm install', 'npm start'],
});

const RUN_LINE = /^(?:npm|pnpm|yarn|bun|node|python3?|pip3?|uv|uvicorn|cargo|go|cmake|make|g\+\+|clang\+\+|dotnet|java|mvn|gradle)\b|^\.\//i;

export function sourceRunGuide(files, language) {
  const readme = String(files?.['README.md'] || '');
  const commands = [];
  for (const line of readme.split(/\r?\n/)) {
    if (/^\s*#/.test(line)) continue;
    const text = line.replace(/^[\s>*\-]*(?:\d+[.)]\s*)?/, '').replace(/^\$\s*/, '').replace(/`/g, '').trim();
    if (!text || text.length > 120 || !RUN_LINE.test(text)) continue;
    commands.push(text);
  }
  const unique = [...new Set(commands)].slice(0, 6);
  return unique.length ? unique : [...(RUN_HINTS[language] || [])];
}

export function sourceProjectEntry(files, language) {
  const paths = Object.keys(files).sort();
  const preferred = {
    python: ['main.py', 'src/main.py', 'app.py', 'src/app.py'],
    rust: ['src/main.rs', 'src/lib.rs', 'main.rs', 'lib.rs'],
    go: ['main.go'],
    cpp: ['src/main.cpp', 'main.cpp', 'src/main.cc', 'main.cc', 'src/main.cxx', 'main.cxx'],
    backend: ['server.js'],
    next: ['app/page.tsx', 'src/app/page.tsx', 'app/page.jsx', 'src/app/page.jsx', 'pages/index.tsx', 'src/pages/index.tsx', 'pages/index.js'],
  }[language] || [];
  return preferred.find((path) => Object.hasOwn(files, path))
    || paths.find((path) => {
      if (language === 'python') return /\.py$/i.test(path);
      if (language === 'rust') return /\.rs$/i.test(path);
      if (language === 'go') return /\.go$/i.test(path);
      if (language === 'cpp') return /\.(?:cpp|cc|cxx)$/i.test(path);
      if (language === 'backend') return /\.(?:js|mjs|cjs)$/i.test(path);
      if (language === 'next') return /(?:^|\/)page\.(?:tsx|jsx|ts|js)$/i.test(path) || /(?:^|\/)(?:app|pages)\//.test(path);
      return false;
    }) || '';
}
