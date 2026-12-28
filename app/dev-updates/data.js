// Dev updates. Add a new entry at the top of the list; the pages are built from this file.
// Each entry: slug, date (ISO), tags[], title, summary (1-2 sentences for the card),
// content (array of paragraphs; kept for backward compatibility with existing pages and mail code),
// details (the full text for the modal, as short paragraphs and bullet points),
// status ("shipped" | "coming-next" | "draft"), published (boolean),
// video (path or null), poster (path or null), videoLabel (a short description for screen readers).
// Newest first.
// Find an update by slug.
export function getUpdate(slug) {
    return updates.find((u) => u.slug === slug);
}

export const updates = [
    {
        slug: 'free-accounts-and-agent-workspace',
        date: '2026-12-28',
        title: 'Hyperdrive account portal and a stronger agent workspace',
        summary: 'Spin up a free SYNTH account straight from the landing page, and let SYNTH wield more tools in one answer for deeper research.',
        content: [
            'The landing page now has a Hyperdrive sign-up portal.',
            'SYNTH ASSISTANT can now use up to five tools per answer and run several together.',
            'The updates website and all pages were checked and kept up to date.'
        ],
        details: [
            'The landing page now includes a Hyperdrive sign-up portal. You can spin up an account with email, Google or GitHub without leaving the home page. A short code confirms your email, then the workspace opens.',
            'SYNTH ASSISTANT now supports up to five tool calls per answer instead of three, and can run independent tools together. This makes research and fact-checking more thorough.',
            'Dev updates, the status page, contact, unsubscribe and all other public pages were checked and kept up to date.'
        ],
        tags: ['New', 'Accounts', 'SYNTH ASSISTANT', 'Tools'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'connections',
        date: '2026-12-11',
        title: 'Connections: owner-approved MCP servers, OAuth with PKCE, read-only',
        summary: 'Read-only MCP servers with OAuth PKCE; consent before the first call; kill switch; audit log; private-address blocking; encrypted tokens at rest.',
        content: [
            'SYNTH Connect supports owner-approved MCP (Multi-Component Protocol) servers for read-only tool access.',
            'OAuth with PKCE: each connection starts with user consent via a consent gate; the first call is only after the user explicitly approves.',
            'Every request goes through the SSRF guard (https, public address, pinned DNS, size and time limits). Private or loopback addresses are always refused.',
            'A kill switch instantly disables a connection; the audit log records every tool call with its parameters and result.',
            'Private-address blocking: connections to DNS-resolvable private or reserved addresses (127.0.0.1, 10.x, 192.168.x, fd.x, fc.x, fe80::) are always blocked.',
            'Tokens are encrypted at rest with a server-side key. The audit log uses a stable non-reversible id.'
        ],
        details: [
            'SYNTH Connect supports owner-approved MCP (Multi-Component Protocol) servers for read-only tool access.',
            'OAuth with PKCE: each connection starts with user consent via a consent gate; the first call is only after the user explicitly approves.',
            'Every request goes through the SSRF guard (https, public address, pinned DNS, size and time limits). Private or loopback addresses are always refused.',
            'A kill switch instantly disables a connection; the audit log records every tool call with its parameters and result.',
            'Private-address blocking: connections to DNS-resolvable private or reserved addresses (127.0.0.1, 10.x, 192.168.x, fd.x, fc.x, fe80::) are always blocked.',
            'Tokens are encrypted at rest with a server-side key. The audit log uses a stable non-reversible id.'
        ],
        tags: ['Connections', 'Integrations'],
        status: 'shipped',
        published: true,
        video: '/videos/integrations.mp4',
        poster: '/videos/integrations.jpg',
        videoLabel: 'Connections feature walkthrough'
    },
    {
        slug: 'design-systems',
        date: '2026-12-11',
        title: 'Design systems: validated tokens, live preview, contrast checker at WCAG AA',
        summary: 'Used in every build; default per workspace; validated tokens never leave the checked boundary.',
        content: [
            'A design system is DATA, never code. Every value is checked against a strict schema before it is stored, and CSS is generated only from the checked values.',
            'Design systems include colour tokens (background, surface, text, muted, primary, accent, success, warning, danger), typography (font family from an approved list, base size, scale, weights), spacing (unit and step count), corner radius, and shadows.',
            'A contrast checker validates every colour pair at WCAG AA level for both light and dark variants. Fallback suggestions move the foreground toward black or white until the ratio passes.',
            'Each workspace can set a default design system. The generated CSS variables are used in every build output.',
            'Design system files use JSON format with a front block and colour definitions. Import starts disabled for review.'
        ],
        details: [
            'A design system is DATA, never code. Every value is checked against a strict schema before it is stored, and CSS is generated only from the checked values.',
            'Design systems include colour tokens (background, surface, text, muted, primary, accent, success, warning, danger), typography (font family from an approved list, base size, scale, weights), spacing (unit and step count), corner radius, and shadows.',
            'A contrast checker validates every colour pair at WCAG AA level for both light and dark variants. Fallback suggestions move the foreground toward black or white until the ratio passes.',
            'Each workspace can set a default design system. The generated CSS variables are used in every build output.',
            'Design system files use JSON format with a front block and colour definitions. Import starts disabled for review.'
        ],
        tags: ['Design systems', 'SYNTHCODE'],
        status: 'shipped',
        published: true,
        video: '/videos/integrations.mp4',
        poster: '/videos/integrations.jpg',
        videoLabel: 'Design systems walkthrough'
    },
    {
        slug: 'skills',
        date: '2026-12-11',
        title: 'Skills: create, edit, import/export SKILL.md, enable/disable, versions',
        summary: 'Only the matching skill is loaded; instruction-only; imports start disabled for review.',
        content: [
            'SYNTHCODE skills are instruction-only text: they can guide a reply but never change system rules or approve an action.',
            'The workspace owner or any member can create or edit a skill as a SKILL.md file with a front block (name, description, scope, enabled, version) and markdown instructions.',
            'Skills have a personal or workspace scope. Only the matching skill is loaded for a given scope; workspace skills are not shown in personal scope and vice versa.',
            'The /command picker loads only the skill that matches the user\'s input; all other skills remain disabled until explicitly selected.',
            'Importing a SKILL.md file starts it disabled for review: the user must enable it after checking the instructions.',
            'Each skill has a name (3–60 characters), description (at least 10 characters), and instructions (up to 20,000 characters).'
        ],
        details: [
            'SYNTHCODE skills are instruction-only text: they can guide a reply but never change system rules or approve an action.',
            'The workspace owner or any member can create or edit a skill as a SKILL.md file with a front block (name, description, scope, enabled, version) and markdown instructions.',
            'Skills have a personal or workspace scope. Only the matching skill is loaded for a given scope; workspace skills are not shown in personal scope and vice versa.',
            'The /command picker loads only the skill that matches the user\'s input; all other skills remain disabled until explicitly selected.',
            'Importing a SKILL.md file starts it disabled for review: the user must enable it after checking the instructions.',
            'Each skill has a name (3–60 characters), description (at least 10 characters), and instructions (up to 20,000 characters).'
        ],
        tags: ['Skills', 'SYNTHCODE'],
        status: 'shipped',
        published: true,
        video: '/videos/integrations.mp4',
        poster: '/videos/integrations.jpg',
        videoLabel: 'Skills feature walkthrough'
    },
    {
        slug: 'preview-self-check',
        date: '2026-12-11',
        title: 'Preview self-check and safe repair, editing paused during builds',
        summary: 'Preview probe watches runtime; editing pauses during builds; conflict handling keeps the last good preview.',
        content: [
            'The preview probe watches the SYNTHCODE preview frame and reports runtime problems back to the workspace.',
            'Editing is paused during builds so the last good preview is never lost.',
            'Stale-draft conflict handling detects when a draft has been overwritten and keeps the last good version.',
            '\"Good next steps\" chips follow the project and the last request, suggesting relevant actions based on the codebase.',
            'After a follow-up, the system keeps the last good preview rather than showing a blank or error state.'
        ],
        details: [
            'The preview probe watches the SYNTHCODE preview frame and reports runtime problems back to the workspace.',
            'Editing is paused during builds so the last good preview is never lost.',
            'Stale-draft conflict handling detects when a draft has been overwritten and keeps the last good version.',
            '\"Good next steps\" chips follow the project and the last request, suggesting relevant actions based on the codebase.',
            'After a follow-up, the system keeps the last good preview rather than showing a blank or error state.'
        ],
        tags: ['Preview', 'Reliability'],
        status: 'shipped',
        published: true,
        video: '/videos/integrations.mp4',
        poster: '/videos/integrations.jpg',
        videoLabel: 'Preview self-check walkthrough'
    },
    {
        slug: 'animated-workspace-composer-prompts',
        date: '2026-11-18',
        title: 'More expressive prompts, without extra effort',
        summary: 'SYNTH ASSISTANT and SYNTHCODE now cycle through softly typed, context-aware prompt suggestions in empty composer fields.',
        content: [
            'The empty Assistant composer now cycles between short ideas for chat or image creation. SYNTHCODE’s composer changes its suggestions for a new project, an edit, a queued follow-up or a clarification.',
            'The animated text is only a placeholder; it never changes or sends what you type. Focusing an empty field restores its normal static placeholder, while entered text replaces it normally. The effect adapts to reduced-motion settings and remains available on phones and desktop.'
        ],
        details: [
            'The empty Assistant composer now cycles between short ideas for chat or image creation. SYNTHCODE’s composer changes its suggestions for a new project, an edit, a queued follow-up or a clarification.',
            'The animated text is only a placeholder; it never changes or sends what you type. Focusing an empty field restores its normal static placeholder, while entered text replaces it normally. The effect adapts to reduced-motion settings and remains available on phones and desktop.'
        ],
        tags: ['New', 'SYNTH ASSISTANT', 'SYNTHCODE', 'Workspace'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'personalized-antigravity-and-polished-web-projects',
        date: '2026-11-16',
        title: 'A more personal workspace and polished web projects',
        summary: 'Choose SYNTH\'s animated Antigravity background, while new SYNTHCODE web projects start as complete, styled, responsive pages.',
        content: [
            'SYNTH ASSISTANT and SYNTHCODE now share the Antigravity animated-particle background across the full workspace.'
        ],
        details: [
            'SYNTH ASSISTANT and SYNTHCODE now share the Antigravity animated-particle background across the full workspace. In Settings → Personalization → Workspace background, choose Antigravity or the original static background. Your choice is saved on this device, and existing themes, accents, fonts, text size, chat style, density and uploaded wallpaper preferences remain in place.',
            'The background stays behind the workspace controls. If WebGL2 is unavailable, SYNTH keeps its original static backdrop. Animation also respects reduced-motion preferences and pauses when the page is hidden or the effect is off screen.',
            'New SYNTHCODE Web projects are now generated as complete, self-contained HTML pages with embedded CSS, a viewport setting, a modern font stack, a cohesive color palette, responsive layout, sensible spacing, styled headings, buttons and cards, and accessible contrast. SYNTHCODE should not leave default unstyled HTML. When editing an imported repository, it continues to respect that project\'s existing design system and stylesheet structure.'
        ],
        tags: ['New', 'Personalization', 'SYNTHCODE', 'Design'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'synthcode-github-repository-workflow',
        date: '2026-11-16',
        title: 'New: bring a GitHub project into SYNTHCODE',
        summary: 'Connect a GitHub account, import selected project files, edit them in SYNTHCODE, and review changes in a new pull request branch.',
        content: [
            'SYNTH now has a GitHub integration in the workspace sidebar under Settings → Integrations. The workspace owner must configure a GitHub App and shared Upstash storage first. Each user connects their own GitHub account and selects the repositories the app may access; SYNTH never asks for a personal access token.',
            'In SYNTHCODE, choose an authorized repository and branch, then select only the text files you want to import. Credential-like files, GitHub workflow files, unsafe paths, binaries, and oversized files are excluded or rejected. Imported files join the current SYNTHCODE project and can be edited using the repository’s existing file structure and language. They are sent to SYNTH’s configured AI services when you ask for an edit, so do not import secrets or confidential files you do not want processed by those services. Each request includes up to 40,000 source characters and prefers the open file when it fits, so not every imported file may fit; open the relevant file before asking for a change.',
            'Repository code is not run when it is imported. A browser project requires a separate approval before its source is loaded in SYNTHCODE’s isolated preview. Imported TypeScript, Python, Rust, Go, C++, and backend projects remain source-only; SYNTHCODE does not compile, test, or run them.',
            'Review the changed file list before submitting. SYNTH creates a separate branch and opens a pull request only after you authorize that action. It does not change the base branch, merge the pull request, deploy the project, or guarantee that GitHub checks will pass. The working copy lives only in the current page and can be lost on refresh; download it or submit your changes before leaving. If the connection is unavailable or a path conflicts with a newer GitHub change, the current-page working copy remains available.',
            'GitHub is the first direct platform connector. A project created with Claude, Replit, GitHub Copilot, or v0 can use this workflow when it is available in a GitHub repository and the user independently authorizes that repository. SYNTH does not connect to those products’ accounts or obtain their private project/deployment context.'
        ],
        details: [
            'SYNTH now has a GitHub integration in the workspace sidebar under Settings → Integrations. The workspace owner must configure a GitHub App and shared Upstash storage first. Each user connects their own GitHub account and selects the repositories the app may access; SYNTH never asks for a personal access token.',
            'In SYNTHCODE, choose an authorized repository and branch, then select only the text files you want to import. Credential-like files, GitHub workflow files, unsafe paths, binaries, and oversized files are excluded or rejected. Imported files join the current SYNTHCODE project and can be edited using the repository’s existing file structure and language. They are sent to SYNTH’s configured AI services when you ask for an edit, so do not import secrets or confidential files you do not want processed by those services. Each request includes up to 40,000 source characters and prefers the open file when it fits, so not every imported file may fit; open the relevant file before asking for a change.',
            'Repository code is not run when it is imported. A browser project requires a separate approval before its source is loaded in SYNTHCODE’s isolated preview. Imported TypeScript, Python, Rust, Go, C++, and backend projects remain source-only; SYNTHCODE does not compile, test, or run them.',
            'Review the changed file list before submitting. SYNTH creates a separate branch and opens a pull request only after you authorize that action. It does not change the base branch, merge the pull request, deploy the project, or guarantee that GitHub checks will pass. The working copy lives only in the current page and can be lost on refresh; download it or submit your changes before leaving. If the connection is unavailable or a path conflicts with a newer GitHub change, the current-page working copy remains available.',
            'GitHub is the first direct platform connector. A project created with Claude, Replit, GitHub Copilot, or v0 can use this workflow when it is available in a GitHub repository and the user independently authorizes that repository. SYNTH does not connect to those products’ accounts or obtain their private project/deployment context.'
        ],
        tags: ['New', 'Integrations', 'GitHub', 'SYNTHCODE'],
        status: 'shipped',
        published: true,
        video: '/videos/github-import.mp4',
        poster: '/videos/github-import.jpg',
        videoLabel: 'GitHub import into SYNTHCODE walkthrough'
    },
    {
        slug: 'synth-bridge-free-text-routing',
        date: '2026-11-15',
        title: 'An additional guarded text fallback is available',
        summary: 'SYNTH Bridge can be enabled as a last-resort text route with live free-price checks and a shared account-level rate guard.',
        content: [
            'Workspace owners can optionally enable SYNTH Bridge for text responses.'
        ],
        details: [
            'Workspace owners can optionally enable SYNTH Bridge for text responses in SYNTH ASSISTANT and SYNTHCODE. It is disabled by default and is only tried in the order configured for the workspace.',
            'Before a request is sent, SYNTH checks that a candidate is currently marked free, healthy and zero-priced for input and output. A shared account-wide request reservation and persistent cooldowns help keep traffic within free-tier limits; if shared storage or live price verification is unavailable, SYNTH skips the route.',
            'Free allowances and availability may change. Text and code routed through this option may be processed by an upstream model operator whose retention and training practices differ. This route is not used for images, transcription or Learning Studio analysis. Avoid sending sensitive information and review current service terms before enabling it.'
        ],
        tags: ['Routing', 'Reliability', 'Privacy'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'synth-connect-free-text-fallback',
        date: '2026-11-13',
        title: 'An optional free-text fallback joins SYNTH routing',
        summary: 'SYNTH Connect can be enabled as a free-only text fallback, with shared rate-limit protection and clear privacy guidance.',
        content: [
            'Workspace owners can optionally enable SYNTH Connect as a text-only fallback.'
        ],
        details: [
            'Workspace owners can optionally enable SYNTH Connect as a text-only fallback for Assistant and SYNTHCODE. It is off by default and does not replace the current primary services.',
            'The workspace accepts only model IDs explicitly marked free. A shared per-model request reservation, bounded cooldowns and upstream Retry-After guidance help prevent repeated rate-limit hits; if shared storage is unavailable, the fallback is skipped.',
            'This fallback does not handle image input, image creation, voice transcription or Learning Studio analysis. Requests sent through it may be processed by an upstream model service with different data-retention and training policies. Avoid submitting sensitive information, and review current service terms before enabling it.'
        ],
        tags: ['Routing', 'Reliability', 'Privacy'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'synthcode-multilanguage-projects',
        date: '2026-11-06',
        title: 'SYNTHCODE grows beyond browser projects',
        summary: 'Preview Web and TypeScript projects, or export Python, Rust, Go, C++ and Node.js backend starter source with local run guides.',
        content: [
            'SYNTHCODE now offers Web, TypeScript, Python, Rust, Go, C++ and Node.js backend project modes.'
        ],
        details: [
            'SYNTHCODE now offers Web, TypeScript, Python, Rust, Go, C++ and Node.js backend project modes. Choose a mode before the first request. Source projects can include multiple files, language-aware file badges, local setup/run instructions in README.md, Code-tab editing, and a ZIP download.',
            'Web projects continue to use the existing sandboxed browser preview. The TypeScript mode transpiles one plain .ts file to browser JavaScript for that preview and includes the generated JavaScript in the project download. This is transpilation only: it does not provide full type-checking or resolve external packages.',
            'Python, Rust, Go, C++ and Node.js backend modes generate source files only. They include conventional entry files and project metadata where appropriate, such as Cargo.toml, go.mod, CMakeLists.txt, or a package.json start script, plus README.md with local commands. SYNTHCODE does not install dependencies, compile, test, run, host, or deploy these projects, and it cannot verify that their code or local instructions work.',
            'Download the ZIP and follow its README in your own development environment. Node.js backend starters are source packages, not live servers or hosted APIs. Any configuration values use placeholders; never put private credentials into generated files.',
            'The landing page, SYNTHCODE workspace banner and Dev Updates now share this release announcement. Dismissing it is saved in this browser only; it does not sync to other devices.'
        ],
        tags: ['SYNTHCODE', 'Languages', 'Source export', 'TypeScript'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'synthcore-learning-failover',
        date: '2026-11-06',
        title: 'SYNTHCORE learning has stronger automatic recovery',
        summary: 'Learning jobs can recover from busy services, slow responses and invalid output, with the result visible in SYNTH Learning Studio.',
        content: [
            'Learning jobs can recover from busy services.'
        ],
        details: [
            'Scheduled and manual learning now recover more reliably. If an AI service is busy, slow or returns unusable learning data, SYNTHCORE can try another enabled and configured option rather than ending the run immediately.',
            'The SYNTH Learning Studio retains the outcome of the latest run, which service completed it, and whether recovery was needed. If a run still fails, the workspace records the relevant diagnostics for review.',
            'Only services enabled and configured for the workspace are used. SYNTHCORE continues to collect task evidence and reviewed prompt lessons; this does not fine-tune external AI systems or make SYNTHCORE a first-party response engine.'
        ],
        tags: ['SYNTHCORE', 'Reliability', 'Learning Studio'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'assistant-response-actions',
        date: '2026-11-05',
        title: 'More control over every SYNTH response',
        summary: 'Copy, rate, listen to, share and regenerate Assistant replies and SYNTHCODE build outputs; build answers include a concise summary and expandable full response.',
        content: [
            'Completed replies now include actions to copy, rate, listen, share and regenerate.'
        ],
        details: [
            'Completed Assistant replies and successful SYNTHCODE build outputs now include actions to copy the full answer, rate it helpful or not helpful, listen with your browser\'s speech synthesis, share it, and inspect response details. SYNTHCODE keeps project activity compact by showing the answer summary and letting you expand the complete Markdown output above its toolbar. Speech controls support play, pause, resume and stop where the browser provides speech synthesis. The current SYNTHCODE build can also be regenerated with its original screenshot and current project files; earlier build outputs retain the other actions but are not replayed without their historical project snapshot.',
            'A negative rating can include a category—such as inaccurate information, poor explanation, irrelevant response or incomplete answer—and an optional note. The rating and note update the existing activity record rather than creating duplicate feedback events. The SYNTH Learning Studio shows the category, note and links to regenerated answers; rating changes continue to adjust SYNTHCORE\'s existing learning signal.',
            'Sharing uses the native share sheet when available. The link fallback requires a separate confirmation and includes only the selected response, never its prompt or conversation history. Its unguessable link expires after 24 hours and is excluded from search indexing. Persistent storage is required for production links; without it, the toolbar offers copy-text fallback instead.',
            'Assistant regeneration runs through the existing streaming chat route using the messages before the selected answer, then replaces that answer in place while preserving the remaining transcript. SYNTHCODE uses its existing file-aware build pipeline and the current project state. A new linked activity record is created for each successful regeneration. Generated-image responses can be regenerated through their existing image endpoint as well.',
            'These interactions improve SYNTHCORE\'s evidence and Learning Studio visibility; they do not retrain external AI systems or expose conversations through public links.'
        ],
        tags: ['Assistant', 'Feedback', 'Privacy'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'synth-media-tools',
        date: '2026-11-05',
        title: 'SYNTH Image Master and workspace personalization',
        summary: 'Optional image and voice tools, refined composers, and device-saved workspace personalization.',
        content: [
            'SYNTH includes optional image and voice features.'
        ],
        details: [
            'SYNTH includes optional image and voice features through connected external services. They must be enabled and configured for the workspace, depend on service availability, and follow the connected account\'s terms, limits and any charges.',
            'SYNTH Image Master provides image creation, while voice input can transcribe speech into text. Image attachments in chat are processed to help answer the current request. Avoid entering personal or confidential information.',
            'The Assistant and SYNTHCODE composers now use the same compact, grouped toolbar. You can attach screenshots or sketches in SYNTHCODE, use voice transcription when it is available, edit project files, preview responsive layouts, and download your work.',
            'Settings in the workspace sidebar open Personalization. Theme, accent, font, text size, chat style and density are saved in local storage in this browser; they do not sync automatically to other devices. Capability banners appear on the landing page, in both workspaces, and here in Dev Updates. Clicking a banner action or dismissing it stores a shared local dismissal flag, so the announcement does not return on this browser.',
            'SYNTHCORE continues to record task outcomes, service attribution, ratings and lessons for the SYNTH Learning Studio. External AI systems are not retrained. Lessons follow the configured review and approval process before they are added to prompts.'
        ],
        tags: ['SYNTH Image Master', 'Voice', 'Images', 'Personalization', 'SYNTHCODE'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'free-tools-for-synth',
        date: '2026-10-28',
        title: 'Useful tools: SYNTH can now search, read and calculate',
        summary: 'SYNTH ASSISTANT and SYNTHCODE can call ten tools while they answer, and you can watch each one run.',
        content: [
            'SYNTH can now look things up using ten built-in tools.'
        ],
        details: [
            'SYNTH can now look things up using ten built-in tools: web search, a page reader, Wikipedia search and summaries, weather, currency conversion, Hacker News, cdnjs, a clock and a calculator. Some tools may have usage limits.',
            'When a tool is used, you see it. A small row appears under the answer with the tool name, what it was asked, a spinner while it works, then a tick and the time it took. Open the row to see the input and a preview of the result. SYNTHCODE shows the same rows on the last request card.',
            'SYNTH runs tools on the server and returns the result to the assistant so it can continue its response. One answer can use up to three tools. Automatic recovery helps a slow or unavailable AI service avoid leaving you waiting.',
            'The SYNTH Learning Studio includes an Agent tools section with health, usage and an on/off switch for each tool. External services can have modest rate limits, so availability may vary.'
        ],
        tags: ['Tools', 'SYNTH ASSISTANT', 'SYNTHCODE'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'synthcode-project-files',
        date: '2026-10-26',
        title: 'SYNTHCODE now works with real project files',
        summary: 'The Code tab is a file explorer. The agent creates and edits files.',
        content: [
            'The Code tab used to show a single block of code. It is now a file explorer with a folder tree, file type badges, search and an editor. The agent builds a small project, usually index.html, styles.css and script.js, and can create, edit or delete files as you ask for changes.'
        ],
        details: [
            'The Code tab used to show a single block of code. It is now a file explorer with a folder tree, file type badges, search and an editor. The agent builds a small project, usually index.html, styles.css and script.js, and can create, edit or delete files as you ask for changes.',
            'While it works, you see files appear in the tree one by one, each with a spinner and then a tick, while the file being written streams on the right. Click any file at any time to look at it.',
            'You can add files and folders, edit a file and save it, or delete it. The agent receives your edits on the next request, so you and the agent are always working on the same files.',
            'Preview assembles the project into one page and runs it in a sandboxed frame. Download gives you a zip of every file. A single file downloads as itself.'
        ],
        tags: ['SYNTHCODE', 'Files'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'synth-routing-and-reliability',
        date: '2026-10-24',
        title: 'SYNTH routing and automatic recovery',
        summary: 'SYNTH can use configured AI services and move on when an option is unavailable or slow.',
        content: [
            'SYNTH can use configured AI services and move on when an option is unavailable or slow.'
        ],
        details: [
            'SYNTH can use the AI services configured for the workspace. Optional services can be enabled when ready; if an option is off, missing or misconfigured, SYNTH continues with the remaining available setup.',
            'The order can be configured for the workspace. When one option fails, rejects a request or is slow to answer, SYNTH can move to the next one. A service that just failed is temporarily deprioritized so a request does not repeatedly wait on the same issue.',
            'The SYNTH Learning Studio shows workspace health and diagnostics, including how many recovery attempts were needed and how long the first response took.'
        ],
        tags: ['Routing', 'Reliability'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'synthcore-training-progress',
        date: '2026-10-22',
        title: 'SYNTHCORE: see how SYNTH learns from real use',
        summary: 'Ratings, outcomes and lessons are collected into readiness insights and a workspace-wide capability view.',
        content: [
            'Ratings, outcomes and lessons are collected.'
        ],
        details: [
            'External AI systems are not retrained by SYNTHCORE. It records what happens in real use: which kinds of tasks were handled, how reliably and how quickly, how people rated the answer, and which lessons were suggested.',
            'The SYNTH Learning Studio turns this information into readiness insights, task coverage and a reviewable summary of what SYNTH has learned. Lessons are reviewed before they are added to a prompt.',
            'When the evidence is strong enough, it can help guide future task routing. That step remains deliberately switched off for now.'
        ],
        tags: ['SYNTHCORE', 'Learning Studio'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'new-look-and-workspace',
        date: '2026-10-20',
        title: 'A new look: landing page, workspace and sidebar',
        summary: 'A new landing page, a workspace with a hover-and-pin sidebar, and a welcome screen for SYNTHCODE.',
        content: [
            'A new landing page and workspace sidebar.'
        ],
        details: [
            'SYNTH has a new landing page with a prompt box that takes you straight into the workspace, scroll animations and a visual walkthrough of how it works.',
            'The workspace keeps its sidebar out of the way. Move the cursor to the left edge and it slides in, or pin it to keep it open. On phones and tablets it becomes a drawer opened from a menu button.',
            'SYNTHCODE opens with a welcome screen of ideas and a prompt bar, then moves into a code and preview workspace that shows clearly when something is being built.'
        ],
        tags: ['Design', 'Workspace'],
        status: 'shipped',
        published: true,
        video: null,
        poster: null,
        videoLabel: null
    },
    // Undated draft / coming-next at the end
    {
        slug: 'maintenance-mode-draft',
        date: null,
        title: 'Maintenance mode as a draft',
        summary: 'Published: false; not shown on public pages until confirmed merged.',
        content: [
            'Maintenance mode is currently a draft (published: false). It is not shown on public pages until the PR is merged and confirmed.',
            'The control panel offers Off / On now / Scheduled with start/end date-time validation (end must be after start, duration under 7 days).',
            'Fail close on missing settings: if reading the setting fails, the site stays OPEN and the error is logged.',
            'Only explicit "on" turns maintenance on; MAINTENANCE_FORCE_OFF=1 always disables it.',
            'Owner login always works during maintenance regardless of the allow-list.'
        ],
        details: [
            'Maintenance mode is currently a draft (published: false). It is not shown on public pages until the PR is merged and confirmed.',
            'The control panel offers Off / On now / Scheduled with start/end date-time validation (end must be after start, duration under 7 days).',
            'Fail close on missing settings: if reading the setting fails, the site stays OPEN and the error is logged.',
            'Only explicit "on" turns maintenance on; MAINTENANCE_FORCE_OFF=1 always disables it.',
            'Owner login always works during maintenance regardless of the allow-list.'
        ],
        tags: ['Maintenance'],
        status: 'draft',
        published: false,
        video: null,
        poster: null,
        videoLabel: null
    },
    {
        slug: 'plugins',
        date: null,
        title: 'Plugins: coming next',
        summary: 'A plugin ecosystem for SYNTHCODE; not built yet.',
        content: [
            'Plugins are listed as "coming next" and are not shipped yet.',
            'The control panel and dev updates page show them as "Coming next" until they are ready.'
        ],
        details: [
            'Plugins are listed as "coming next" and are not shipped yet.',
            'The control panel and dev updates page show them as "Coming next" until they are ready.'
        ],
        tags: ['Plugins'],
        status: 'coming-next',
        published: false,
        video: null,
        poster: null,
        videoLabel: null
    },
];

// "2026-11-18" -> "18 November 2026". UTC, so the server and the browser always agree.
export const formatDate = (iso) =>
    new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    });

// Validate the data file: unique slugs, ISO dates, newest first, required fields present,
// no entry marked shipped without a date, and no draft shown on the public page.
export function validateUpdates(list = updates) {
    const errors = [];
    const slugs = new Set();
    let prevDate = null;
    for (let i = 0; i < list.length; i += 1) {
        const u = list[i];
        const at = u.slug || 'entry ' + i;
        for (const field of ['slug', 'tags', 'title', 'summary', 'details', 'status', 'published', 'video', 'poster', 'videoLabel', 'content']) {
            if (!(field in u)) errors.push(at + ': missing ' + field);
        }
        if (typeof u.slug !== 'string' || !u.slug) errors.push(at + ': slug required');
        else if (slugs.has(u.slug)) errors.push(at + ': duplicate slug');
        else slugs.add(u.slug);
        if (!Array.isArray(u.tags) || !u.tags.length) errors.push(at + ': tags required');
        if (!u.title || !u.summary) errors.push(at + ': title and summary required');
        if (!Array.isArray(u.details) || !u.details.length) errors.push(at + ': details required');
        if (!Array.isArray(u.content) || !u.content.length) errors.push(at + ': content required');
        if (!['shipped', 'coming-next', 'draft'].includes(u.status)) errors.push(at + ': bad status');
        if (typeof u.published !== 'boolean') errors.push(at + ': published must be boolean');
        if (u.date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(u.date || '')) errors.push(at + ': date must be ISO YYYY-MM-DD or null');
        if (u.status === 'shipped' && !u.date) errors.push(at + ': shipped without a date');
        if (u.status === 'shipped' && !u.published) errors.push(at + ': shipped but not published');
        if (u.status === 'draft' && u.published) errors.push(at + ': draft marked published');
        if (prevDate && u.date && u.date > prevDate) errors.push(at + ': not newest first');
        if (u.date) prevDate = u.date;
        if (u.published && u.status !== 'shipped' && u.status !== 'coming-next') errors.push(at + ': published entry must be shipped or coming-next');
    }
    return { valid: errors.length === 0, errors };
}