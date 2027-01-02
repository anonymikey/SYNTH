# SYNTH

Free-tier AI assistant (SYNTH ASSISTANT) and responsive web app builder (SYNTHCODE), with provider failover, optional Cloudflare image/voice tools, admin learning evidence and browser-saved personalization. Next.js 15; user accounts use Supabase Auth, and temporary data uses Upstash Redis.
Written from scratch (not derived from Freebuff's code), so it is yours to license as you like.

## Run locally
```
npm install
cp .env.example .env.local   # add your key
npm run dev
```

## Get a free key (pick one)
| Provider | AI_BASE_URL | Notes |
|---|---|---|
| OpenRouter (default) | `https://openrouter.ai/api/v1` | Free account, no card. Models ending in `:free`. The picker lists them automatically and the server refuses non-free ones. |
| Groq | `https://api.groq.com/openai/v1` | Free tier, very fast. |
| Google AI Studio | `https://generativelanguage.googleapis.com/v1beta/openai` | Free Gemini tier. Set DEFAULT_MODEL yourself. |

Free model lineups change often, so the picker reads the provider's live list. Set `DEFAULT_MODEL` to the one that works best for you. If the chosen model is rate-limited, the next two are tried automatically.

## Deploy
1. Push to GitHub.
2. Import the repo at vercel.com/new.
3. Add `AI_API_KEY` (and optionally `AI_BASE_URL`, `DEFAULT_MODEL`) under Environment Variables.
4. Add `SUPABASE_URL` and `SUPABASE_ANON_KEY` for user accounts. See `docs/accounts-setup.md` for the database migration, redirect URLs and email code templates.
5. Deploy.

Your key is used server-side only. Workspace requests require a signed-in account. Add rate limits before sharing widely.

## Workspace appearance
Open **Settings** at the bottom of the sidebar, then choose **Personalization**. The workspace uses Sora headings and Inter body text by default; you can switch to system, serif or monospace fonts, choose Dark, Light, System, Aurora, Obsidian, Ember or Forest themes, change accent colors used by highlights and bars, adjust text size, and choose chat bubble style and message spacing. You can also upload a raster background image, preview it, adjust its readability overlay and remove it; images are resized and saved only in local storage in this browser and are not uploaded to SYNTH. Preferences save automatically. The Assistant and SYNTHCODE composers share the same compact toolbar layout; uploaded screenshots, voice input and image generation remain available where relevant. A capabilities announcement links the landing page, both workspaces and Dev Updates; clicking one of its actions or its close button dismisses it across all four areas using one shared local-storage flag in that browser.

## Assistant response actions
Completed Assistant answers and successful SYNTHCODE build outputs include copy, helpful/not-helpful feedback, browser read-aloud controls, sharing and response details. SYNTHCODE shows a concise reply summary with the full Markdown answer expandable above the same toolbar. Negative feedback can include one of five categories and an optional note. It updates the same interaction event used by Admin and SYNTHCORE; rating changes are applied to existing model-level counts rather than recorded as duplicate events. The Admin recent-activity table displays feedback details and links regenerated events to the response they replaced. Assistant replies regenerate using the preceding conversation context; the latest SYNTHCODE output regenerates through the existing file-aware build route using current project files and its original screenshot. Earlier build outputs retain copy/rating/speech/share/details but are not replayed without their historical project snapshot.

Share uses the browser's native share sheet when available. Otherwise, the user can explicitly create a 24-hour link that contains **only one selected response**, not its prompt or conversation history. The token is unguessable, the page is excluded from search indexing, and production links require persistent Upstash storage. If that storage is unavailable, the safe fallback is copying the response text. Anyone given a valid share link can view that response until it expires; review sensitive content before creating one. Generated image files are not embedded in response text links; use their Download image control to share the image itself.

## Accounts
SYNTH uses Supabase Auth for signup, login, email confirmation codes, sign-in codes and password reset. The `/app` workspace and its APIs require a signed-in account. Unauthenticated visitors go to `/signup` first, and the requested workspace path is kept through sign-in. The sidebar account menu signs out through `/auth/signout`. Upstash Redis remains for temporary data such as rate limits, cooldowns, logs, share links, OAuth state and secrets. Chats and projects are saved to the signed-in account through `/api/chats` and `/api/projects`, with Row Level Security in `supabase/migrations/0002_chats_projects.sql`. The sidebar lists saved chats and projects, and the workspace saves changes on its own after a short pause. Uploaded and generated image pixels are not stored with saved chats.

Setup steps are in `docs/accounts-setup.md`. The Phase 1 database migration is `supabase/migrations/0001_accounts.sql`.

## Ideas for next
Potential future work—not shipped: persistent saved chats/projects across sessions, team accounts, broader rate limits for chat, one-click publishing of SYNTHCODE projects, and an advanced model-comparison view. Markdown answers, code rendering and multi-file projects with a file explorer are already available.

## Learning and admin panel

SYNTH's model weights do not change. What learns is its **memory**: a store of short lessons that is added to every prompt.

**How it learns**
1. Every chat and build is logged (emails and long numbers are stripped), and users can rate replies Helpful / Not helpful. Errors count as negative.
2. Once a day (Vercel Cron, 03:00 UTC) and whenever you press *Run learning now*, an active model reads recent activity and writes (a) lessons and (b) weak areas with severity. The learning completion tries up to three eligible OpenRouter models, then enabled, configured learning-capable providers; the optional UnoRouter and APInex free-text fallbacks are deliberately excluded from Learning Studio analysis. Rate-limited models are cooled down, time is reserved for later providers, and malformed JSON is treated as a failed attempt so another model can try. The Learning Studio records the successful model and failed attempts.
3. **Only lessons you approve in /admin are injected into prompts.** Set `AUTO_APPROVE=true` to let its own lessons go live automatically. Lessons from other agents always wait for review.

At least one fallback provider must be enabled, have valid server credentials, and appear in `PROVIDER_ORDER` for it to be used; disabled providers are never called. If every configured provider or persistent storage is unavailable, a run can still fail, and the Admin panel reports the attempted targets. SYNTHCORE currently learns prompt memory and readiness evidence—it does not fine-tune model weights. Using SYNTHCORE as the first inference model later requires an actual trained model/endpoint and a separate inference-routing integration; the readiness percentage alone does not activate one.

**Learning from other agents**
- Push: `POST /api/agents/ingest` with header `x-agent-key` and body `{"lessons":[{"topic":"...","text":"..."}]}`. Keys come from `AGENT_KEYS`.
- Pull: list JSON feed URLs shaped like `{"lessons":[...]}` in `AGENT_FEEDS`; the daily job fetches them.

**Admin panel** at `/admin` (password = `ADMIN_PASSWORD`): activity and rating stats, focus areas ranked by severity, lessons by source with approve/reject/delete, manual lessons, recent activity, run learning now.

**Setup**: in Vercel, Storage > Marketplace > Upstash Redis (free tier) and connect it to the project, then set `ADMIN_PASSWORD` and `CRON_SECRET`. Without Redis the app still works but data resets between requests.

Because logs contain what people type, tell your users (the footer notice does) and check the privacy rules where you operate.

## Images
Add images in SYNTH ASSISTANT or SYNTHCODE with the **Add image** button, by pasting (Ctrl/Cmd+V) or by dropping files. Up to 4 per message. They are resized in the browser (longest side 1568 px) and sent as inline data, so they never need storage. Only image-capable models are used when an image is attached: OpenRouter reports this per model, and those models show "(images)" in the picker. Images are passed to the model provider but SYNTH does not store them; only a text marker such as "[1 image]" appears in the logs. In SYNTHCODE, a screenshot or sketch is recreated as a working page.

## Logo and icons
`public/logo.png` (full logo) and `public/logo-mark.png` (emblem) are used in the app. `app/icon.png`, `app/apple-icon.png` and `app/favicon.ico` are picked up by Next.js automatically for browser tabs and home screens. To change the logo, replace these files.

## Automatic model switching
The model is chosen on the server; visitors never see or pick it. With an image attached, only vision-capable models are used; otherwise the top-ranked free models. If a model errors (rate limit, rejected key, empty or broken stream, or no first token within 14 s), SYNTH silently moves to the next one, up to 3 retries, before showing a friendly message. Failures are recorded in the admin panel under "Model switching log". `/api/models` is admin-only.

## Providers: OpenRouter by default; SPARK, Cloudflare, UnoRouter and APInex optional
**OpenRouter is the default and the recommended stable setup.** Set `AI_API_KEY` and SYNTH works out of the box. SPARK, Cloudflare Workers AI, UnoRouter and APInex are optional providers, **disabled by default**. A missing or broken provider never blocks the others.

| Variable | Meaning |
|---|---|
| `ENABLE_SPARK=false` | Default. SPARK is ignored completely. |
| `SPARK_BASE_URL`, `SPARK_API_KEY` | Your gateway address (with or without `/v1`) and its unified key (`freellmapi-...`). |
| `SPARK_VISION_MODEL`, `SPARK_CODE_MODEL` | Optional gateway profiles (for example `auto:vision`, `auto:coding`) used as the first route. |
| `ENABLE_CLOUDFLARE=false` | Default. Cloudflare Workers AI is not called unless enabled. |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Cloudflare account ID and API token, used only on the server. Never expose the token in browser code. |
| `ENABLE_UNOROUTER=false` | Default. The optional free-model text fallback is skipped unless explicitly enabled. |
| `UNOROUTER_API_KEY` | Server-only UnoRouter key. Set an account spending limit and model allowlist there; SYNTH still independently rejects every configured model ID not ending in `:free`. |
| `UNOROUTER_FREE_MODELS` | Optional comma-separated free model IDs, e.g. `deepseek/deepseek-v4.1-flash-1017:free`. Defaults use two catalog IDs. |
| `ENABLE_APINEX=false` | Default. The optional free-model text fallback is skipped unless explicitly enabled. |
| `APINEX_API_KEY` | Server-only APInex key. Do not expose it in browser code or share it with users. |
| `APINEX_FREE_MODELS` | Optional comma-separated candidate IDs. SYNTH accepts only the `free/` namespace, then verifies live `allowFree`, health and zero input/output prices before use. |
| `PROVIDER_ORDER=openrouter,spark,cloudflare,unorouter,apinex` | Provider priority. For example, move a provider to the start of the list to try it first. Disabled, unavailable or explicitly omitted providers are skipped. |
| `GATEWAY_MODE` | Legacy SPARK shortcut: `disabled`, `fallback` or `primary`. It overrides the provider order with the documented default order, putting SPARK first for `primary`. |

**Turning SPARK on later**
1. Run FreeLLMAPI on a server you control (it is a long-running server, so not Vercel). Add free provider keys in its dashboard and copy the unified key.
2. In Vercel set `SPARK_BASE_URL`, `SPARK_API_KEY` and `ENABLE_SPARK=true`, then redeploy.
3. Leave `PROVIDER_ORDER=openrouter,spark,cloudflare,unorouter,apinex` to use optional services as later fallbacks, or move a provider to the start of the list.

### UnoRouter free-model fallback
UnoRouter is an optional OpenAI-compatible **text-only** fallback. To enable it, set `ENABLE_UNOROUTER=true`, add `UNOROUTER_API_KEY` as a server-only secret and include `unorouter` in `PROVIDER_ORDER`, then redeploy. SYNTH will only call model identifiers whose full ID ends exactly in `:free`; paid IDs are dropped before routing. Free catalog availability and upstream limits can change. SYNTH enforces a conservative shared one-request-per-model-per-minute reservation across its users, honors bounded `Retry-After` values, stores cooldown timestamps in connected Upstash Redis, and quickly moves to the next configured service on rate limit or failure. If shared storage is unavailable, it skips UnoRouter rather than risk duplicate calls. It is not used for image input, image generation, transcription or Learning Studio analysis.

When enabled, Assistant/SYNTHCODE prompts routed through this option pass through UnoRouter to whichever upstream free-model operator serves the request. Those operators may have different data retention or training practices, and some model routes may require additional consent. Do not enable this fallback for sensitive prompts unless you have reviewed the current UnoRouter and upstream terms/privacy policies. Its free model IDs do not use UnoRouter account balance, but free capacity is variable and does not provide reliable service availability.

### APInex free-model fallback
APInex is an optional, disabled-by-default **text-only** fallback for Assistant and SYNTHCODE. To enable it, add `APINEX_API_KEY` as a server-only Vercel environment variable, set `ENABLE_APINEX=true`, ensure Upstash Redis is connected, add `apinex` to `PROVIDER_ORDER` if that variable is explicitly set, and redeploy. `APINEX_FREE_MODELS` may select candidate IDs, but SYNTH re-fetches the live catalog when APInex's fallback turn is reached and requires the ID to be in the `free/` namespace, `allowFree: true`, marked healthy, and priced at exactly zero for both input and output. Catalog eligibility is not served from a stale snapshot. If the catalog cannot be verified, the model is omitted; a paid model is never used as a fallback.

The APInex Free account is documented at 15 inference requests/minute across its account. SYNTH conservatively reserves one account-wide request slot at a time through shared Upstash Redis, honors bounded rate-limit retry/reset headers, and shares 402 availability cooldowns across Vercel instances. APInex documents 402 for insufficient balance or API-key allowance; SYNTH reads only the subscription reset timestamp, never stores balance information, and does not attempt a paid model. If a cooldown cannot be persisted atomically, SYNTH sets a separate shared 24-hour circuit hold rather than retrying too soon. If Redis is missing or unavailable, it skips APInex. Free-model access and daily allowances can still change or run out, so another configured provider may be used instead. APInex is not used for images, transcription or Learning Studio analysis.

Assistant and SYNTHCODE text/code sent through this option are processed by the external service and its upstream model operator. APInex's public policy does not specify a retention period for prompts or list every upstream operator; policies can vary. Avoid sensitive prompts and review current APInex and upstream terms before enabling this route for public users.

### Cloudflare Workers AI, image generation and voice input
Enable Cloudflare by setting `ENABLE_CLOUDFLARE=true`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_API_TOKEN` in the server environment. Create a least-privilege token for Workers AI; the token is used only on the server. Add `cloudflare` to `PROVIDER_ORDER` where you want it tried. SYNTH uses Cloudflare's OpenAI-compatible chat endpoint with the same streaming, task, tool, image-input, failover and attribution path as the other providers. Image messages are routed to a vision-capable model.

The chat composer also detects plain-language image requests (for example “draw a neon fox logo”, or a message starting with `/image`) and creates the image without a separate mode, showing staged progress wording and animation while it renders. The finished image keeps its own Edit, Share, Download, full-size and more actions, a short follow-up such as “make the sky purple” edits the previous image, Regenerate produces a new take, and the assistant replies with a caption instead of a bare file. Short voice transcription is available too. These use Cloudflare Workers AI's FLUX.1 [schnell] and Whisper models, separately from chat failover. Image generation is capped at five requests per network per hour and transcription at ten; Upstash Redis makes these limits shared across app instances, while the no-Redis development fallback is best-effort. Their model outcomes are counted in SYNTHCORE and provider diagnostics. Cloudflare's Free plan includes 10,000 Neurons per day; further requests fail after the allocation is exhausted on the Free plan. Keep the Cloudflare account on Workers Free to avoid paid overage. If the account is upgraded to Workers Paid, usage above the daily free allocation can be billed. SYNTH does not select models Cloudflare marks as paid-only. The one-million-token context models currently require paid access, so SYNTH intentionally excludes them while configured for no payments. Model availability and limits can change; check Cloudflare's current [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [model catalog](https://developers.cloudflare.com/workers-ai/models/) before enabling or changing models.

**What happens when things go wrong**
- `ENABLE_SPARK=true` but a variable is missing: SPARK is skipped and OpenRouter serves everything. The admin panel shows SYNTHSPARK as Missing with a note.
- A provider errors, rejects its key, breaks the stream or shows no first token within 14 seconds: SYNTH silently moves to the next target. With two providers, each gets two tries before the other is used, up to four attempts in total. A provider that just failed is tried last for 90 seconds, so the next request does not wait on it.
- Everything fails: the user gets a clear "busy, try again" message (HTTP 503 with `Retry-After`). The app stays usable and the next request starts fresh.
- Model-level cool-downs (rate-limited or failing models go to the back of the list) still apply inside each provider.

**Routing by task.** SYNTH ASSISTANT asks the gateway for `auto` (images are restricted to vision-capable models by the gateway); SYNTHCODE asks for `auto:smart` with a code hint. On OpenRouter, the assistant prefers vision-capable models and SYNTHCODE prefers code/reasoning models, and safety classifiers are never used.

**Diagnostics.** /admin shows Provider health (OpenRouter: OK or Missing; SYNTHSPARK: Enabled, Disabled, Missing or Enabled but failing; a Disabled gateway is neutral, not an error) and "SYNTHSPARK Engine Diagnostics": time, task, target node, failover count, latency to first token and status (Success, Fallback or Failed).

**SYNTHCORE (training stats).** Every served request is attributed to the node that answered (for example `openrouter/<model>` or the gateway's real `<provider>/<model>`), by task type. Ratings, failures, latency and lessons authored are added, whichever provider answered. /admin shows each model's training share, success, helpful rate, latency and what it can do, plus an overall readiness percentage. This is accumulated evidence, not retraining of the models.

Note: FreeLLMAPI describes itself as a personal-experimentation tool, and free tiers have their own terms and rate limits. Review them before serving the public through it. OpenRouter stays available as the fallback.

## Preview smoke test

Run the connection-phase checks against a deployed preview. The script never calls a model and it never stores a secret.

```
node test/preview-smoke.mjs https://your-preview.example [owner-password]
```

It prints PASS or FAIL for each check and exits non-zero if any check fails. The owner password is optional. Without it, the admin-only checks cannot run and they report FAIL. Keep the password in memory only; do not put it in a file.

## Troubleshooting
- **"Missing Authentication header" or 401:** the API key is empty, mistyped or rejected. SYNTH now trims spaces and quotes, but check that the variable is named exactly `AI_API_KEY`, is enabled for **Production**, and that you **redeployed** after adding it. `/admin` shows an "AI key" status.
- **Storage "Missing" in /admin:** connect Upstash Redis (Vercel, Storage tab) and redeploy.
- Models are ranked automatically (safety classifiers and embedding models are excluded). Set `DEFAULT_MODEL` to pin your favourite.

## Landing page and routes
`/` is the landing page (`components/landing/`, styles in `app/landing.css`). `/app` is the workspace and `/admin` the dashboard. The landing prompt box sends the visitor to `/app` and starts the build or answer automatically.
Swap points for React Bits are in `components/landing/bits.js` (Shiny Text, Count Up, Logo Loop, Spotlight Card, Tech Text wordmark). Paste a React Bits component over the matching export and keep its name and props.

## SYNTHCODE welcome screen
Until a build starts, SYNTHCODE shows a full-page welcome: heading, subtitle, four example prompts (they fill the box so you can edit them), an animated how-it-works flow and a prompt dock at the bottom (Enter builds, Shift+Enter adds a line, paste or drop images). If the very first build fails or is stopped, you return to this screen with your prompt restored.

## SYNTHCODE project files
The Code tab is a file explorer, not a single code view. The agent builds a small project (usually `index.html`, `styles.css`, `script.js`) and creates, edits or deletes files in it; you see each file appear live while it is written, then browse, search, edit, add and delete files yourself. The agent receives your edits on the next request, so you and the agent work on the same files.
- **Preview** bundles the project into one page (linked stylesheets and scripts are inlined) and runs it in a sandboxed frame. It has no server, so projects are plain HTML, CSS and JavaScript.
- **Download** gives a `.zip` of all files (a single file downloads as itself). **Share** sends the same file through the device share sheet where supported.
- The agent's reply format is one fenced block per file with its path, for example ```` ```html file=index.html ````. A plain single ```` ```html ```` block still works and becomes `index.html`. Files to remove go in a ```` ```delete ```` block. See `lib/files.js`.
- After each request, the files it created (+) or edited (~) are listed under "Last request"; click one to open it.

## Chat areas
When you scroll up in SYNTH ASSISTANT or in the SYNTHCODE prompt panel, SYNTH stops auto-scrolling so you can read, and a round down-arrow button appears to jump back to the newest message. Sending a message always jumps to the bottom.

## Agent tools (free)
SYNTH ASSISTANT and SYNTHCODE can use tools while they answer, and you see each one as it runs: a row under the message with the tool name, its input, a spinner, then a tick and the time taken (open the row for the input and a result preview). In SYNTHCODE the same rows appear on the "Last request" card, and the stage bar says "using <tool>" while one runs.

**Every tool is free and works without an account or key.**

| Tool | What it does | Service |
|---|---|---|
| `web#search` | Web search (titles, links, excerpts) | Tavily keyless mode |
| `web#read` | Reads a public page. Tries Jina Reader, then Tavily extract | Jina Reader, Tavily |
| `wikipedia#search`, `wikipedia#summary` | Find and summarise articles | Wikipedia API |
| `weather#forecast` | Current weather and forecast for a place | Open-Meteo |
| `hackernews#search` | Tech news and discussion | HN Algolia API |
| `cdnjs#search` | Exact CDN links and versions for libraries (SYNTHCODE) | cdnjs API |
| `currency#convert` | Currency conversion | ExchangeRate-API open endpoint |
| `clock#now` | Today's date and time in any timezone | built in |
| `calc#evaluate` | Exact arithmetic (a small parser, no `eval`) | built in |

**How it works.** The model is told which tools exist. To use one it replies with a `<tool_call>` block; SYNTH holds that text back from the user, runs the tool on the server, hands the result back, and the model continues. Up to 3 tools per answer. Every model step goes through the same provider and model failover as before, so a dead provider can never leave a tool round hanging. Tool results are passed as untrusted data, and any tool-call text inside a result is neutralised. A link pasted into a message is read automatically before the model answers (turn off with `TOOLS_AUTO_READ=false`).

**Admin.** /admin has an "Agent tools" section: which tools are on, calls, success rate, average time, last use and last problem per tool, a health state (Healthy, Degraded, Down, Off, or Not used yet), a "Check" button that runs one sample call (not counted as usage), per-tool on/off switches, and the 25 most recent calls. A tool is Down when most of its recent calls failed, or when a newer check failed. Tool usage is recorded whichever model or provider answered. Master switch: `ENABLE_TOOLS=false`.

**Optional free keys.** `TAVILY_API_KEY` (free tier) and `JINA_API_KEY` only raise rate limits. Keyless limits are modest, so if search or the reader starts returning "limit reached" under load, add a free key.

**Things to know**
- The public chat endpoint can trigger these tools, so a busy site can hit the free services' keyless limits. Add the free keys, or turn individual tools off in /admin.
- Pasted links and `web#read` pass the address to Jina or Tavily to fetch it. Search queries go to Tavily. Weather places go to Open-Meteo. Do not paste confidential links.
- Open-Meteo is free for non-commercial use; check its terms before running SYNTH commercially.
- Design credit: the tool ids (`provider#endpoint`) and the idea of described, health-tracked tools come from Monid's open connector standard (github.com/monid-ai/monid, MIT). Monid's own engine and catalog are not used: they need Deno and a vendor account per connector, billed through Monid, which conflicts with a free-only setup.

## Status alerts, Dev update emails and contact form

SYNTH can email people who ask for it. Email is optional: without `RESEND_API_KEY` the pages still work, subscriptions are still stored, and nothing is sent.

**Configure it.** Add these under Environment Variables (see `.env.example`):

- `RESEND_API_KEY` — from resend.com/api-keys.
- `RESEND_FROM` — a sender on the domain verified in Resend. SYNTH sends from `mail.synth.anonymiketech.space`, so the default is `SYNTH <hello@mail.synth.anonymiketech.space>`.
- `RESEND_UPDATE_FROM` — optional; the sender name used for Dev update mail only. It defaults to `Mike From SYNTH <hello@mail.synth.anonymiketech.space>`; status, announcement and contact mail keep `RESEND_FROM`.
- `CONTACT_INBOX` — where contact-form messages go. Defaults to `anonymiketech@gmail.com`.
- `SYNTH_SITE_URL` — the absolute origin used in email links, `https://synth.anonymiketech.space`. Use the site domain here, never the `mail.` sending subdomain; Vercel's production URL is used when this is unset.
- `EMAIL_UNSUBSCRIBE_SECRET` — optional; unsubscribe tokens default to `ADMIN_PASSWORD`.

**Delivery timing.** `/api/status` answers the visitor first and queues the transition check with Next's `after()`, so a page refresh or a status poll never waits on Resend. `GET /api/cron/status` (Bearer `CRON_SECRET`) runs the same check synchronously for scheduled use.

**What people can subscribe to.** Every SYNTH account joins both lists automatically on its first workspace visit (`subscribeAccount`, source `account`). The `/status` page offers outage and resolution alerts; `/dev-updates` offers every Dev update. Both forms let visitors pick one or both topics, and every subscriber gets their own unsubscribe link. Subscribers live in the same Upstash Redis as the rest of SYNTH. An unsubscribe link removes the record and leaves a tombstone, so the next sign-in does not add the address back; only an explicit form signup opts in again. Settings → Notification → Email updates shows two switches (Dev updates and Service status) backed by `GET`/`POST /api/account/email`. Turning a switch off removes that topic at once; turning both off keeps a record with no topics, so nothing is mailed and the next sign-in does not switch them back on. Learning Studio → Subscribers & email has an **Add existing accounts to the list** button that runs `sync-accounts` for accounts created before this rule; people who unsubscribed and accounts with both switches off stay out.

**Outage and resolution mail.** The public status route already reads retained routing outcomes, so it also checks for a change in the overall observed state (operational, degraded, outage) and emails status subscribers on transitions, including the "resolved" message back to operational. A ten-minute cooldown stops flapping from sending a burst, and the first observation after a deploy only records a baseline. Detection rides on the status API while the status page is used, and `GET /api/cron/status` (authorized with `CRON_SECRET`) now runs the same check in `vercel.json` every 10 minutes, so an outage or recovery is mailed even when nobody has the status page open.

**Sending from Learning Studio.** `/learning-studio` → Subscribers & email shows the counts and the **Account email list**: each stored account email with Dev updates on or off, status emails on or off, its state (Subscribed, Turned off in Settings, or Unsubscribed), and the date and time the person opted out (empty while mail is on). It sends any published Dev update to its subscribers, and sends a custom subject and message to everyone. Each send is capped at 300 recipients per run and stops cleanly on a provider error. Unsubscribe links now keep the address in the tombstone (index `email:left-list`), so the admin list can show who left; links used before this change have no stored address and do not appear.

**Send test email.** The same section has a Send test email control: type an address and it mails four fixed samples — status notice, Dev update, announcement and contact copy — to that address only, never to subscribers. The samples use the real templates and senders, so the Dev update arrives from `RESEND_UPDATE_FROM` (the Mike sender) and the other three from `RESEND_FROM` (SYNTH). A sample carries an unsubscribe link only when the address is already a subscriber, so a fresh inbox shows the design without a dead link.

**Automatic Dev update mail.** `GET /api/cron/updates` (Bearer `CRON_SECRET`, listed in `vercel.json` as a daily 09:00 UTC cron) mails the newest entry in `app/dev-updates/data.js` to subscribers of Dev updates, once, and records it under the `updatesSent` key. The first run treats the existing archive as already sent, so switching the schedule on never mails old updates; a send that fails is not recorded and is retried the next day. Publishing an update is therefore the whole workflow — no manual send is needed, though the Learning Studio button stays available for a resend.

**Mail design.** All four mails share one branded shell: dark SYNTH palette, gradient accent strip, state-coloured badge with a pulsing dot, quoted blocks with a coloured spine, and a gradient button. Motion (a slow gradient sheen, a staggered rise and the pulse) is declared in a `<style>` block with no `animation-fill-mode`, so clients that strip CSS animation — or readers with reduced motion — still see the full message.

**Contact form.** `/contact` posts to `/api/contact`, which validates and rate-limits the message and delivers it to `CONTACT_INBOX` with the sender's address as the reply-to. Contact messages are not stored by SYNTH.

Accounts and email lists are linked by email address. A signed-in account is added to both lists automatically, and the address can leave with the unsubscribe link in any email.
