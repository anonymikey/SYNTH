# TODO

## SYNTHCODE source-project modes

- [x] Add selectable Python, Rust, Go, C++, and Node.js backend starter modes to SYNTHCODE. Generate their source files, conventional project/build/dependency metadata, and local run instructions; make the project files browsable/editable in the existing Code explorer and downloadable as a ZIP.
- [x] Keep Web browser preview and the existing TypeScript browser preview working. TypeScript transpiles `.ts` for the preview but does not provide full type-checking or package imports.
- [x] Clearly identify Python, Rust, Go, C++, and Node.js backend projects as source exports only: SYNTHCODE does not compile, test, run, host, or deploy those projects. Do not execute generated code in the SYNTH app server or iframe; include a preview notice and default these projects to the Code view.
- [x] Validate essential source/build files and require README.md to contain a language-appropriate local build/run/test command before accepting a result; preserve retry behavior for malformed output.

## One combined release update and banners

- [x] Add one Dev Update covering the TypeScript preview and the Python, Rust, Go, C++, and Node.js backend source-export modes together, with the not-compiled/tested/run/deployed limitation stated explicitly.
- [x] Update the SYNTHCODE workspace and landing-page capability banners to describe the same supported modes and limitations. Keep the copy responsive and branded, preserve the release-notes link on mobile, and increment the local dismissal key so users who dismissed the previous announcement can see this release once.
- [x] Update landing-page FAQ and metadata where needed so they distinguish browser previews from source-only exports and do not imply live backend execution.

## Auto language selection and SYNTHCODE-only preferences

- [x] Default new SYNTHCODE projects to Auto and let the existing generation agent choose the best supported output mode for the request: Web, TypeScript, Python, Rust, Go, C++, or Node.js backend. Keep language choice within the current generation/failover path—no separate routing-model call.
- [x] Add a language-preference settings side panel inside SYNTHCODE only. Let users keep Auto or select an explicit supported language; persist the preference locally. A changed preference applies to new projects only, while edits to an open project preserve its original effective language. New/Reset starts a clean project using the saved preference.
- [x] Resolve the agent's selected mode safely, validate generated files against that mode, hide the internal mode marker from user-visible output, and preserve one bounded formatting retry plus existing provider failover. Keep Web/TypeScript browser-preview behavior and source-only limits for Python/Rust/Go/C++/Node.js backend projects.

## Responsive workspaces

- [x] Organize SYNTH Assistant and SYNTHCODE at desktop, tablet, and phone widths. Keep content and controls within the viewport, allow long messages/files to wrap or scroll inside their pane, and prevent horizontal page overflow.
- [x] Keep Assistant conversation, response actions, image/voice controls and composer readable and touch-usable on small screens.
- [x] Keep Builder project/history, mode/settings access, composer controls, preview/code tabs, file explorer and download/share actions orderly on small screens. Make the settings drawer accessible from both Describe and Preview/Code panes, fit the viewport, and remain keyboard-accessible; preserve the desktop split-pane experience.

## SYNTH Assistant welcome layout

- [x] Reorganize the empty SYNTH AI Assistant state to align spacing and wording with the supplied reference: keep the SYNTH logo visible on the welcome surface and use a clear hierarchy of concise headline/copy, the working composer and actionable prompt suggestions.
- [x] Preserve SYNTH's dark atmospheric style, glass surfaces, colors and overlay sidebar behavior; do not copy another product's full visual identity or branding.
- [x] Keep existing content and functionality: attachment/paste/drop, voice input, image generation, seed prompts, conversation history, response toolbar, tool runs, clear chat, errors and the connected-service privacy note must continue to work. The composer returns to the workspace footer once a conversation starts.
- [x] Keep the welcome state and active conversation orderly on desktop, tablet and phone. Avoid horizontal page overflow; allow internal vertical scrolling when the prompt/composer/suggestions exceed a short viewport and keep controls touch-usable.

- [x] Configure the pinned Agent-Reach v1.6.1 Python service behind a private Vercel Services binding from the existing Next.js frontend. Keep public routes on Next.js, preserve the existing cron schedule and leave the Python worker without a public route.
- [x] Expose only unauthenticated public GitHub search/read and YouTube search/read/subtitle actions through SYNTH's existing shared tool registry, available to both Assistant and SYNTHCODE. Retain SYNTH's existing web search and page reader; do not enable Agent-Reach web, Whisper transcription, login-gated or experimental channels.
- [x] Keep the integration read-only and credential-free: accept only the approved channel/action/parameter allowlist, use an empty temporary service home, never use or return account cookies/tokens, bound source text/results, enforce strict timeouts, and return generic failures for rate limits/challenges/unavailable services.
- [x] Carry safe, bounded GitHub/YouTube title, host, excerpt and HTTP(S) link metadata through the existing tool events to the response Sources disclosure and compact tool activity preview, without persisting source content or displaying Agent-Reach/backend identifiers.
- [ ] Before production release, verify a Vercel Preview builds both services, injects `AGENT_REACH_URL`, and preserves the existing `/api/cron/learn` behavior.

- [x] Continue through configured learning providers/models on timeout, HTTP errors, malformed responses or failed output validation. If all attempts fail, save the failure and attempt details and retain the interaction evidence for a later run; do not add lessons from an invalid analysis.
- [x] Honor rate-limit `Retry-After` values in delay-seconds and HTTP-date form with a bounded cooldown, and skip OpenRouter models already cooling when no healthy candidates remain so the next configured service gets the remaining budget.
- [x] Label the Learning Studio status based on `CRON_SECRET` as cron authorization readiness, not successful scheduled training; keep the latest run's actual success/failure shown separately.
- [x] Persist provider/model cooldown timestamps in shared storage with expiry so a fresh serverless instance does not immediately retry a rate-limited target; never store provider credentials or raw error bodies.
- [x] Make `/api/cron/learn` return a non-2xx status when the analysis fails, while leaving the detailed result in Learning Studio; keep successful and no-op runs successful.
- [x] Bound shared cooldown-storage reads/writes and keep them best-effort so a stalled Redis request cannot delay provider failover.
- [x] Require complete `lessons` and `weak_areas` arrays and validate each retained model-generated entry before treating analysis as successful.

## Settings tabs and notification preferences

- [x] Keep the existing sidebar **Settings** button and dialog, organized into two accessible tabs named exactly **Personalization** and **Notification**. Preserve all current appearance choices and their existing local-storage behavior in Personalization.
- [x] In Notification, let each user opt in through an explicit browser-permission button and choose whether to notify for completed Assistant tasks, completed SYNTHCODE builds, and (optionally) failed tasks. Let users separately control the favicon dot and notification sounds; save preferences in this browser and provide graceful guidance for unsupported or denied browser notifications.
- [x] When an enabled task completes while the SYNTH workspace tab is hidden, show a generic browser notification only if permission has been granted. Do not expose prompts, responses, files, images or backend/model names in notification text. Clear the favicon dot when the user returns or acknowledges the notice; do not alter normal task behavior when notifications are unavailable.
- [x] Provide distinct, previewable sound choices per task. Allow the authenticated Learning Studio admin to set safe workspace default sounds for Assistant and SYNTHCODE; users may override defaults in their own Notification settings. Validate sound IDs and use generated Web Audio tones rather than loading arbitrary audio files.
- [x] Keep the notification settings and tab controls readable, keyboard-accessible and responsive on desktop, tablet and phone. Clearly explain that task notifications require the SYNTH page to remain loaded; do not imply browser-closed/Web Push delivery.

## Notification setup suggestion

- [x] Show a small, non-blocking notification suggestion above the composer in both SYNTH ASSISTANT and SYNTHCODE whenever that workspace's task notification is not set up.
- [x] Provide an **Enable** action that requests browser permission only on the user's click and enables that workspace's notification category. If browser permission is denied, explain how to change site permission rather than repeatedly prompting; hide the suggestion where browser notifications are unsupported.
- [x] Provide a close control that snoozes the suggestion only for the current tab session while setup remains incomplete. Re-show it in a later session until that workspace is configured, and keep it hidden after setup.
- [x] Keep the suggestion compact, accessible and responsive, and never block the task composer or normal workspace behavior.

## Assistant response formatting and website sources

- [x] Render valid Markdown headings, unordered/ordered lists, paragraphs, inline emphasis/code/links, blockquotes and fenced code as formatted content instead of showing heading hashes or list markers as raw characters; keep ordinary literal hash characters as content.
- [x] Carry structured source metadata from website-search/page-reader and approved public GitHub/YouTube results through the existing Assistant and SYNTHCODE tool events to the response that used them. Keep it bounded, deduplicated, HTTPS-only, response-scoped and safe to render; do not add it to server-side activity/training records or expose backend identifiers.
- [x] Add an accessible per-response Sources disclosure with compact source previews (title, website/host and excerpt) and an explicit safe external link. Keep the existing response toolbar and tool activity; improve expanded website-tool results so visitors can review source previews without a wall of raw URL text.
- [x] Keep the new formatting and source-review UI readable and usable on desktop, tablet and phone, within SYNTH's existing dark-glass visual style.

## Optional UnoRouter fallback

- [x] Add UnoRouter as a disabled-by-default server-side fallback in the existing Assistant and SYNTHCODE routing chain. Keep its API key out of client bundles and logs; skip it when disabled, unconfigured, or misconfigured, and preserve the existing provider order and normal behavior.
- [x] Restrict every UnoRouter request to configured model IDs ending exactly in `:free`; never route to paid model IDs or spend UnoRouter balance. Keep the optional route text-only unless a specific free model is verified for image input; the initial implementation must skip image tasks.
- [x] Honor UnoRouter `Retry-After` in seconds or HTTP-date form on rate limits, bound cooldowns, persist model cooldown timestamps in shared storage with short timeouts, and skip UnoRouter if shared storage is missing or fails its atomic rate-limit reservation. Skip cooling models while continuing to the next eligible model/provider without delaying healthy fallbacks.
- [x] Keep UnoRouter out of image generation, transcription, and Learning Studio model-generated training; report its protected Learning Studio health state using SYNTH's existing safe provider aliases, without displaying model IDs or credentials.
- [x] Document the optional server environment settings and free-only restriction; retain generic user-facing failures, and verify free-model validation, provider order, rate-limit fallback/cooldown, complete tests, and production build.

## Optional APInex free-model fallback

- [x] Add APInex as a disabled-by-default, last-by-default server-side text fallback shared by SYNTH ASSISTANT and SYNTHCODE. Use only the fixed documented API host and a server-only API key; preserve the existing providers, order overrides and failover behavior. Never route APInex image payloads, image-generation/transcription jobs, or Learning Studio training analysis.
- [x] Route only configured `free/` candidates that a fresh live catalog fetch confirms have `allowFree: true`, healthy status, and exactly zero input/output USD prices; never reuse stale catalog eligibility snapshots. If eligibility cannot be verified, skip APInex; never route to or charge a paid model. Honor its 15-requests-per-minute account-wide limit across models and API keys with a shared atomic Upstash reservation; missing, timed-out or already-claimed storage means immediate failover.
- [x] On rate-limit/upstream responses, honor bounded Retry-After and rate-limit reset headers, persist only shared cooldown deadlines, and avoid repeated requests when the free allowance is unavailable. If atomic cooldown persistence fails, set a separate shared 24-hour circuit hold. Keep visitor copy generic but disclose external/upstream processing; report health only in Learning Studio with SYNTH-safe labels. Document key setup and limits; keep the integration disabled until the owner adds the key privately and opts in. The complete 119-test suite and production build pass; browser bundles contain no APInex host, key name or configured model identifiers.

## Real-time provider health

- [x] Add a **Real-time Providers Health** panel to the authenticated admin page. Show each routed/configured provider's current state from real task outcomes in the last 15 minutes, with clear Healthy, Degraded, Down, Ready/idle, Off, and not-routed distinctions; include recent success and failure counts, last success, and last issue.
- [x] Refresh the provider snapshot on page load and automatically every 15 seconds while the admin tab is visible, refresh immediately when the tab becomes visible again, and provide a manual refresh control plus last-updated/error feedback. Pause automatic polling while hidden and retain the last usable snapshot if refresh fails.
- [x] Keep the endpoint admin-authenticated, use shared task diagnostics rather than sending provider test prompts or consuming model quotas, and show only SYNTH-safe provider aliases. Keep the panel readable and responsive in the existing Learning Studio style. The admin endpoint performs a bounded, strict read of the full retained task log so storage failures preserve the previous snapshot rather than appearing as fresh zero traffic.

## SYNTHCODE template gallery

- [x] Add a **Start with a template** section directly below the main prompt box on SYNTHCODE's home screen. Include category filter tabs named **Featured, All, Landing pages, Stores, Portfolio, Games, SaaS, Starters** and functional horizontal navigation arrows. Below the tabs, display a six-card grid with dark-themed thumbnail previews and titles. Clicking any template card must fill the existing prompt input with a detailed starter prompt for that template style and focus the input.

## SYNTHCODE unified welcome page

- [x] Present the SYNTHCODE logo, headline, guidance, quick prompt ideas, existing composer, and template gallery as one cohesive welcome page. Keep the template gallery directly below the composer; preserve attachments, language settings, voice input, notification setup, template filters/cards and prompt-to-composer focus behavior. Keep the animated workflow explanation in the same page.
- [x] Use one page-level vertical scroll surface instead of separate nested welcome/dock scroll areas. Preserve SYNTH's visual style and welcome-to-build animations; make template tabs and pager comfortable touch targets and signpost horizontal category overflow. Keep the page tidy and free of horizontal overflow on desktop, tablet, phone and short viewports.

## Expanded workspace Personalization

- [x] Add **Dark, Light, and System** theme choices plus distinct stylish palette options. Apply each theme consistently across the AI workspace, keep existing accent/font/chat/density settings, and have System follow the device's appearance.
- [x] Let users choose a custom workspace background image, preview it, adjust a readability overlay, and remove it. Keep the image local to this browser; do not upload it or send it to an API. Validate and compress accepted raster images before saving them with the existing personalization preferences.
- [x] When a user chooses a theme, show a brief animated message that enters and disappears, including “Switching off the lights” for Dark and a matching message for every other theme. Keep it accessible, respect reduced-motion settings, and preserve current Settings tabs and responsive behavior.


## Public SYNTH status dashboard

- [x] Add a public `/status` page with an overall live status summary and distinct rows for SYNTH ASSISTANT, SYNTHCODE, image generation and voice transcription. Show each service's current observed state, recent routed-request count, successful routed-response ratio, appropriately labelled response-time metric and update time; do not imply these measurements guarantee end-to-end completion.
- [x] Show 90 daily color-coded history bars per service in a familiar public status-page pattern. Bars must summarize retained real SYNTH request-routing outcomes only; a period with no recorded requests is visibly neutral and must not be presented as healthy uptime. Explain the latest-500-record coverage limit and do not send synthetic provider probes.
- [x] Refresh the public snapshot every 15 seconds only while the page is visible, refresh immediately when it becomes visible again, offer manual refresh, and retain the last good snapshot with clear stale/error feedback if an update fails. Prevent duplicate in-flight refreshes.
- [x] Keep the page SYNTH-branded, animated and responsive. Make every history bar's date/result understandable on hover and keyboard focus, provide mobile-safe horizontal history navigation, respect reduced-motion preferences, and never expose raw provider/model IDs, provider errors, secrets, prompts, response text, or private activity records.


## Integrations center and supported platform access

- [x] Add an **Integrations** section inside the existing sidebar **Settings** dialog, available from both SYNTH ASSISTANT and SYNTHCODE. Mark it **New**, preserve Personalization and Notification behavior, and make the tab keyboard-accessible. Show connection state, account identity, repository-install scope, disconnect controls, and clear owner setup guidance when GitHub is not configured without exposing a public source-repository link. Never expose a user access/refresh token in browser storage, HTML or logs.
- [x] Implement a first-party GitHub App authorization flow with random `state`, PKCE S256, short-lived Redis authorization state, expiring user access/refresh token rotation, AES-GCM-encrypted shared-storage sessions, HTTP-only secure cookies, same-origin checks for mutations, disconnect/revocation, and selected-repository installation. After user authorization, continue directly to GitHub App installation/repository selection; return to SYNTH only after validating the installation and show a clear animated success confirmation. Use only documented minimum repository permissions for source import and pull requests; access remains bounded by both app installation and the user's GitHub rights.
- [x] In SYNTHCODE, let a connected user select an authorized GitHub repository and branch and import chosen text project files. Reject unsafe paths, binary/oversized files, credential/workflow files and oversized imports. Show that imported source is sent to SYNTH's configured AI services when the user asks for edits. Feed imports through the existing SYNTHCODE project/file pipeline; preserve its language-mode and source-only/no-execution limits and keep a local working copy if GitHub is temporarily unavailable.
- [x] Let users inspect changed paths and explicitly create a new Git branch plus a pull request. Never write directly to the base branch or auto-merge. Do not run repository code on import; require a separate, informed approval before using the existing isolated browser preview, and retain the source-only/no-run boundary for non-browser modes. Keep GitHub authorization, import, file edits, PR publication and any external deployment visibly separate. Preserve the working copy after PR errors or conflicts.
- [x] Add a new Dev Updates article and **New** feature marker that describe only the implemented GitHub workflow, setup requirements and privacy/permission limits. Explain that a shared GitHub repository is the interoperability path for projects from other AI tools; do not claim direct Claude, Replit, Copilot or v0 account access unless that separate connection is implemented.
- [x] Add the supplied `synth-github-update.mp4` to project static assets and feature it on the **GitHub in SYNTHCODE** Dev Updates entry. Show a native `<video controls playsinline>` player at full available card width, 16:9 aspect ratio and rounded corners; clicking **Read more** on that entry opens a responsive video modal. Also feature the video on the landing page as the newest SYNTHCODE implementation, with responsive styling and an update link.

## Future direct third-party connections

- [ ] Add any direct Claude, Replit, GitHub Copilot, v0 or other service connection only when that specific service documents a supported API/MCP/OAuth path. Each adapter must use the user's own authorization, narrow scopes, disconnect/revocation, and explicit approval for writes; do not reuse a shared API key or imply that GitHub repository linking grants account/deployment access.

## SYNTHCODE focused editor and approval-aware collaboration

- [x] Keep the existing split workspace, but focus the Code view on the open file: collapse the file-tree navigation initially, provide clear accessible controls to show/hide it, and preserve file browsing, search, create, edit and delete actions. Make the active prompt/history pane more compact rather than removing the composer; keep preview/code, GitHub, download/share and language controls reachable on desktop, tablet and phone.
- [x] Improve SYNTHCODE's coding instructions for Web, TypeScript, source-only projects and imported repositories. Inspect supplied source, the open-file hint and a bounded recent-turn summary; follow existing project conventions and preserve existing code unless a requested change requires editing it.
- [x] For requests affecting authentication/security, access control, secrets, billing/payments, stored data/database migrations, dependencies/toolchains, production/deployment or other difficult-to-reverse behavior, explain the risk and ask the user for explicit approval before contacting a generation provider or changing project files. Do not add approval friction to ordinary reversible edits. If a sensitive file change is discovered outside the approved request, stage the proposed changes without applying them and let the user explicitly apply or discard them.
- [x] When SYNTHCODE needs material clarification, show its question without treating the absence of file blocks as a formatting failure or changing project files; let the user respond with the question and recent project context available. Support explanation/review-only requests without inventing file changes.
- [x] After a completed edit, show an accurate concise summary and a few relevant one-click next-step suggestions. Never claim code was built, tested or run unless SYNTHCODE actually performed that operation. Keep consent, suggestions, status and editor controls accessible, responsive and consistent with SYNTH styling and reduced-motion preferences.


## SYNTHCODE workspace UI-only redesign

- [x] Redesign `/app` as a neat, colourful, professional SYNTHCODE workspace without removing or changing any existing feature, route, data flow or behavior. Preserve Preview/Code views, device switcher, refresh, the existing full-screen preview action, copy, download, send, Import from GitHub, microphone, New, Build, Settings and message actions. Keep the SYNTH brand and dark theme; use Inter, the existing icon set, 8px spacing, consistent radii and at least 40px touch targets.
- [x] Use a slim 56px topbar with the existing menu/sidebar action, logo plus SYNTHCODE wordmark and tagline hidden on small screens, current project name with a green Ready pill or a pink pulsing Building… state, Settings, and a circular SYNTH brand identity mark (do not imply an account because SYNTH has no user profile system). On desktop, show two resizable panes with a draggable divider and a collapse/restore control; target a 380–420px left Assistant pane by default.
- [x] Keep the Assistant pane header pinned, its conversation scrollable as clean message cards, response actions in one compact row (Copy, Like, Dislike, Read aloud, Share, Regenerate, More), “Good next steps” in one horizontally scrolling collapsible chip row, and the composer pinned at the bottom, auto-growing, Enter to build and Shift+Enter for a new line. Keep Build gradient-primary and visibly enabled/disabled/loading.
- [x] Group the right-pane toolbar as Preview/Code/(Files only for imported GitHub projects) on the left, then readable Import from GitHub, a segmented Desktop/Tablet/Phone switcher, and refresh/open/copy/download/send actions on the right. Style the preview on a neutral dark surround inside a browser-like frame with a slim address bar; animate and center device widths; keep friendly empty, skeleton-loading and error states.
- [x] In Code, preserve file navigation and operations; show imported/modified badges, file tabs and line numbers in the monospace editor. When imported repository files change, show a bottom bar with Review changes and Open pull request, connected to the existing reviewable PR flow, and retain disabled review/publication actions when there are no changes.
- [x] Below 900px, use a single-column workspace and bottom Chat/Preview/Code navigation. Prevent horizontal page scrolling and respect phone safe areas. Add subtle hover/press/focus styles, 150–250ms transitions, visible focus rings, aria-labels/tooltips for icon buttons, text contrast of at least 4.5:1 and `prefers-reduced-motion` behavior. Check at 1440px, 1024px and 390px widths; fix overlaps, clipping and scroll problems.


## SYNTHCODE styled self-contained Web generation

- [x] In SYNTHCODE's generation instructions, require every new Web/TypeScript browser project—and every Auto/backend-selected project that includes a browser UI—to have a complete `index.html` document with viewport metadata and its CSS embedded in a `<style>` block. Require a modern system font stack, cohesive color palette, responsive layout with sensible spacing, styled headings/buttons/cards, and WCAG AA text contrast (4.5:1 normal text, 3:1 large text), with visible focus states. Never output unstyled default HTML.
- [x] Carry the same design requirement into provider retries and web-page edits, but preserve an existing project’s established component/theme/stylesheet architecture; do not impose single-file HTML on imported GitHub repositories and do not invent a UI for server-only or command-line projects. Keep new starters free of unnecessary external CSS/font downloads and dependencies.


## Animated typing placeholders in SYNTH ASSISTANT and SYNTHCODE

- [x] Add the React Bits TextType animation to the Assistant and SYNTHCODE workspace composers. Rotate relevant prompts rather than the demo copy, using 75ms typing, a 1500ms pause, 50ms backspace deletion, fade-in typing, a 0.2 mistake rate, and a gliding bar cursor.
- [x] Cover Assistant text and image prompts, the SYNTHCODE welcome composer, and active build/edit/queued/clarification states. Keep every current textarea controlled and preserve its ref, static fallback placeholder, input/paste/voice behavior, auto-resizing, keyboard submission, build queueing, and accessible label.
- [x] Keep the animated layer non-interactive and hidden from assistive technology; show it only when the field is visible, empty and unfocused, stop it when the user focuses or enters text, suspend it in hidden/offscreen workspace tabs, and honor reduced-motion preferences. Keep layouts responsive without clipping or horizontal overflow.
- [x] Add a concise Dev Updates announcement for the new workspace composer interaction.


## Shared Antigravity background for SYNTH ASSISTANT and SYNTHCODE

- [x] Use the supplied React Bits Antigravity component as the default background across both SYNTH ASSISTANT and SYNTHCODE. Cover the workspace behind the content instead of leaving the demo's 400px height. Use the configured colors `['#5227FF', '#FF9FFC', '#B497CF']`, `count={1500}`, `magnetRadius={9}`, `ringRadius={7}`, `particleSize={0.9}` and `autoAnimate={true}`.
- [x] Keep every user's current theme, accent color, font, text size, chat style, density, uploaded wallpaper and wallpaper dim preference intact. Add an additive, locally saved background-effect preference so users can choose Antigravity or the original static workspace background in Settings → Personalization → Workspace background. Keep the existing wallpaper upload/remove and readability-overlay controls working; selecting/resetting the effect must not erase unrelated preferences.
- [x] Use the provided component/CSS source without adding an unnecessary dependency; keep the original CSS background visible if WebGL2 is unavailable. Keep the canvas decorative and non-blocking, keep its drawing sized to the responsive workspace, and stop repeated animation work for hidden/offscreen pages and when reduced motion is enabled.

## SYNTH Learning Studio reliability and compact management

- [x] The manual Learning Now action and authorized cron route use the same learning pipeline. Collect no more than 150 recent interactions; redact email and phone-like strings and cap prompt/reply size. Do not run analysis with fewer than three interactions. Keep feed imports limited to three public HTTPS JSON feeds, five seconds each, and 256 KiB each; imported lessons remain pending review.
- [x] Validate model output as useful structured JSON with valid `lessons` and `weak_areas`; reject malformed, sensitive, duplicate and empty results. Persist validated lessons, focus areas and the final run result; keep analysis-created lessons pending unless the existing explicit `AUTO_APPROVE=true` setting is enabled. Atomically deduplicate lesson text across concurrent sources.
- [x] Serialize manual and scheduled jobs with one shared owner-checked 150-second lock. Fail closed before any provider request when shared storage is missing or cannot confirm the lock. Represent insufficient data honestly, return a distinct conflict for another active run, use bounded provider requests, and return non-2xx for analysis failure rather than reporting false success.
- [x] Honor bounded seconds and HTTP-date `Retry-After`. After OpenRouter 429, 401, 5xx or timeout, cool the provider account-wide and skip sibling models during that run; move to the next configured analysis provider within the 40-second total and 14-second per-call budgets. Discover current free fallback model IDs from UnoRouter's live catalog only when the Assistant/SYNTHCODE router reaches it; fail closed on paid, stale, unsupported or unknown IDs. Do not use these optional text fallbacks for Learning Studio analysis.
- [x] Report image-provider timeouts as HTTP 504 and sanitize credential-like text in saved diagnostics and logs. Keep provider health derived from configuration and real routed outcomes; do not send probes or test prompts.
- [x] Make the existing Learning Studio easier to manage without removing features or replacing its design: sticky section shortcuts, one panel open at a time, Training Progress first, run control and result feedback together, collapsible long tables, and independently scrollable lesson/focus lists; honor small screens and reduced-motion settings.
- [ ] Complete a live provider-backed Learning Studio run and verify its actual production persistence. This remains open until real configured provider credentials, shared storage, and at least three safe interactions are available in a controlled environment; a mocked provider/Redis test is not real training.

## Plugins (coming next)

- [x] Define the plugin manifest format and validation (`lib/plugin-manifest.js`).
- [x] Add plugin storage (install, uninstall, enable/disable) on top of `lib/db.js`.
- [x] Merge plugin MCP tools, skills, commands and hooks into the request runtime.
- [x] Add Settings → Plugins tab with install (JSON) and list view.
- [x] Add SSRF-safe manifest/zip fetch and zip extraction (`lib/plugin-source.js`).
- [x] Add command palette support for `/plugin:command` (`lib/plugin-commands.js`).
- [ ] Add fixed-action hooks (addContext, requireConfirmation, log, block).
- [ ] Add admin view of installed plugins.
- [ ] Publish a Dev Updates article and capability banner when shipped.
