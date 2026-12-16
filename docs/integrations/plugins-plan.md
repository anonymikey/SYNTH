# Plugins in SYNTH workspaces — implementation plan

**Status:** Phase 1 and Phase 2 are built, and plugin commands are in the composer palette. Workspace-level install, an admin view and the Dev Updates article are still open. The Dev Updates entry `plugins` is still marked "coming next".

## 1. What a plugin is in SYNTH

A plugin is one installable unit that can add any mix of:

- **MCP connectors** — pointers to remote MCP servers (reuse `lib/connections.js` and `lib/mcp-client.js`).
- **Skills** — instruction text that teaches SYNTH a workflow (reuse `lib/skills.js` and `lib/skill-store.js`).
- **Commands** — named actions a user can run (for example `/expense-report`).
- **Agents** — specialized sub-prompts SYNTH can delegate part of a task to.
- **Hooks** — event handlers that run on tool calls, tool results, or agent lifecycle events.
- **Optional UI** — small read-only or confirm dialogs (only when a structured result needs them).

A plugin with only one of these pieces is complete. This matches the Claude / OpenAI / GitHub Copilot plugin model, but adapted to SYNTH's free-only, no-server-execution rules.

Plugins are **not** a way to run code on the SYNTH server. SYNTH never executes plugin code. A plugin only declares data (manifest, skills, commands) and remote MCP endpoints that SYNTH calls on the user's behalf. This keeps the "free, no paid external dependency" and "no server-side exec" boundaries intact.

## 2. What SYNTH already has (reuse, do not rebuild)

| Building block | Where it lives | Reuse for plugins |
|---|---|---|
| MCP connections (catalog + custom) | `lib/connections.js`, `lib/connection-store.js`, `lib/connection-runtime.js`, `components/ConnectionsSettings.js`, `app/api/connections/` | A plugin's "connector" is just a connection entry plus a manifest reference. |
| Skills (personal / workspace) | `lib/skills.js`, `lib/skill-store.js`, `components/SkillsSettings.js`, `app/api/skills/` | A plugin ships skill files (SKILL.md with front matter). Installing a plugin imports those skills into a new `plugin` scope. |
| Agent tools (built-in) | `lib/tools.js`, `lib/tool-calls.js`, `components/ToolRuns.js` | Plugin MCP tools are merged into the tool registry at request time, gated by the connection's allow-list. |
| GitHub integration | `lib/github-app.js`, `lib/github-repo.js`, `components/GitHubIntegrationSettings.js` | Pattern to copy: OAuth/PKCE, encrypted server-side tokens, HTTP-only cookie, disconnect/revoke. |
| Settings dialog tabs | `components/Personalization.js`, `components/NotificationSettings.js`, `components/ConnectionsSettings.js` | Add a `Plugins` tab. |
| Dev Updates | `app/dev-updates/data.js` | Add a "Plugins" article when shipped. |

## 3. Manifest format

A plugin is a folder (or a single uploaded `.zip` / `.tar.gz`) with this layout:

```
my-plugin/
  plugin.json            # manifest (optional but recommended)
  skills/
    my-skill/
      SKILL.md           # skill with front matter (name, description, scope, enabled, version)
  commands/
    do-thing.md          # command body, optional front matter
  agents/
    reviewer.agent.md    # subagent prompt
  hooks.json             # lifecycle hooks (event -> action)
  mcp.json               # MCP server entries (name, url, auth, scopes, allowed tools)
  README.md
  LICENSE
```

`plugin.json`:

```json
{
  "name": "my-plugin",
  "displayName": "My Plugin",
  "version": "1.0.0",
  "description": "Short summary.",
  "author": { "name": "...", "url": "..." },
  "license": "MIT",
  "keywords": ["..."],
  "defaultEnabled": true,
  "dependencies": ["other-plugin-name"],
  "components": {
    "skills": "skills/",
    "commands": "commands/",
    "agents": "agents/",
    "hooks": "hooks.json",
    "mcpServers": "mcp.json"
  },
  "userConfig": [
    { "key": "API_TOKEN", "label": "API token", "secret": true, "required": true }
  ]
}
```

Rules:

- `name` is the permanent identity (slug, 3–60 chars, lowercase letters/numbers/dashes). It never changes after release.
- `version` follows semver. Upgrading replaces the plugin's bundled components.
- `userConfig` values are stored server-side (encrypted, like GitHub tokens). The browser never sees secrets.
- Only the manifest plus the listed component files are read. Anything else is ignored.
- A plugin with no manifest still loads if it has the standard layout (`skills/`, `commands/`, `mcp.json`); the name then comes from the folder name.

## 4. Scopes and ownership

Reuse the existing skill scopes plus one new one:

- `personal` — one user's browser (current).
- `workspace` — shared across the workspace (current).
- `plugin` — owned by an installed plugin. Read-only to users; removed when the plugin is uninstalled. A plugin can ship skills into `personal` or `workspace` scope on install, or keep them in `plugin` scope (default).

Plugins themselves are scoped:

- **User-installed** (personal): only that browser/user sees it. Stored under the user's key.
- **Workspace-installed** (admin): an admin installs it once; everyone in the workspace gets it. Stored under a workspace key.

For the first release, support **user-installed plugins only**, like skills. Workspace-level plugin install can come later, gated by `ADMIN_PASSWORD`.

## 5. Install flow

1. User opens **Settings → Plugins**.
2. Three entry points:
   - **Browse** — a small built-in catalog (a JSON file in the repo, like `lib/connector-catalog.js`). No external network required for the catalog itself; each entry links to a manifest URL or a `.zip`.
   - **Install from URL** — paste a URL to a `plugin.json` or a `.zip`. SYNTH fetches it server-side (SSRF-safe, same checks as `lib/ssrf.js`), validates the manifest, and stores it.
   - **Import folder** — drag/drop a folder or `.zip` in the browser; files are uploaded to a server route that validates and stores them.
3. SYNTH shows the manifest (name, version, author, license, components, requested `userConfig`) and asks for confirmation.
4. If `userConfig` has required secrets, the user enters them; values go to encrypted server storage.
5. On confirm, SYNTH writes the plugin record and its components (skills, commands, agents, hooks, MCP entries) into storage.
6. The plugin appears in the list with enable/disable and uninstall controls.

Updates: re-install the same `name` with a higher `version` replaces the components. Old skill/command ids are removed; user edits to plugin-shipped skills are discarded (they are read-only).

## 6. Runtime: how a plugin changes a request

### 6.1 Tool registry

At request time, SYNTH builds the tool list from:

1. Built-in tools (`lib/tools.js`).
2. Enabled connections' MCP tools (existing).
3. **New:** enabled plugins' MCP tools (from `mcp.json`), merged into the connection runtime with the plugin's allowed-tools filter.

Plugin MCP servers use the same connection runtime as custom connections, including OAuth/PKCE where needed. A plugin can declare `auth: "none" | "oauth" | "apiKey"`; `apiKey` reads from `userConfig`.

### 6.2 Skills

Plugin-shipped skills are loaded into the skill matcher alongside personal/workspace skills. They are tagged with their plugin name so the UI can show "from plugin X". Disabled plugins contribute no skills.

### 6.3 Commands

A command is a named prompt template. `/plugin-name:command-name` (or `/command-name` if unique) expands to the command body, which is then sent as the user's request with the plugin's skills attached. Commands are pure text; they do not run code.

### 6.4 Agents

An agent is a sub-prompt SYNTH can delegate to (like a specialized reviewer). For the first release, agents are **not** auto-delegated; they are exposed as commands or as skill bundles only. Auto-delegation can come later.

### 6.5 Hooks

Hooks are event handlers declared as data, not code. Supported events:

- `beforeToolCall` — can rewrite input or cancel the call.
- `afterToolCall` — can annotate the result.
- `beforeSend` / `afterResponse` — can add context or post-process.

A hook action is one of a small fixed set (not arbitrary code): `addContext`, `requireConfirmation`, `log`, `block`. This avoids running plugin code while still allowing useful behavior.

## 7. Storage

Reuse `lib/db.js` (Upstash Redis or in-memory). New keys:

- `plugins:user:{owner}` — hash of installed plugins (id -> manifest + status).
- `plugins:workspace` — workspace-scoped plugins (admin).
- `plugin-components:{pluginId}` — skills, commands, agents, hooks, MCP entries.
- `plugin-config:{pluginId}` — encrypted `userConfig` values (reuse the GitHub token encryption helper).

No new storage backend. If Redis is missing, plugins work in-memory per instance (same as skills today), with a clear warning.

## 8. Security

- **No code execution.** Plugins are data only. Hooks are a fixed action set. MCP servers run on the plugin author's infrastructure, not on SYNTH.
- **SSRF protection** on manifest/zip fetches (reuse `lib/ssrf.js`).
- **Path safety** on zip extraction (reuse the GitHub import path checks).
- **Size limits**: manifest <= 64 KB, total plugin <= 5 MB, skill <= 20 KB, command <= 8 KB.
- **Trust**: show author, license, and a "this plugin can read/write via its MCP servers" warning before install. Default new plugins to **disabled** until the user enables them. Only enable automatically when `defaultEnabled: true` **and** the user confirms.
- **Secrets**: `userConfig` secrets are encrypted at rest and never returned to the browser after entry.
- **Disconnect/uninstall**: removes the plugin and all its components (skills, commands, MCP entries, hooks). Plugin-shipped skills that the user edited are discarded.

## 9. UI

Add a `Plugins` tab to the existing Settings dialog (next to Personalization, Notification, Integrations, Connections, Skills).

- **List view**: installed plugins with name, version, author, status (enabled/disabled), and enable/disable + uninstall buttons.
- **Detail view**: manifest, components, requested `userConfig`, links.
- **Install dialog**: URL/folder/zip input, manifest preview, consent, secret entry.
- **Catalog view**: built-in catalog cards (reuse the Connections catalog card style).

Also surface plugin status in the admin panel: installed count, enabled count, last error per plugin.

## 10. Phases

**Phase 1 — Data and storage (no UI).**
- `lib/plugin-manifest.js`: parse and validate a manifest.
- `lib/plugin-store.js`: install/uninstall/enable/disable/list, component storage.
- `lib/plugin-runtime.js`: merge plugin MCP tools, skills, commands, hooks into a request.
- Tests for manifest parsing, storage, and runtime merge.

**Phase 2 — API routes.** (built)
- `app/api/plugins/` (list, install, uninstall, enable, config, source preview).
- SSRF-safe fetch + zip extraction in `lib/plugin-source.js`: https on port 443, a public address only, pinned DNS, bounded size and time, in-memory extraction, checked paths, 64 KB manifest and 5 MB bundle limits.
- Consent and same-origin checks (reuse `requestOriginOk`).

**Phase 3 — UI.**
- Settings → Plugins tab.
- Catalog, install dialog, detail view, status badges.
- Dev Updates article + capability banner + landing copy.

**Phase 4 — Hooks and commands.**
- Command palette integration (`/plugin:command`) through `lib/plugin-commands.js`. Built: the composer lists enabled plugin commands, and a chosen command adds its stored body as reference data.
- Hook execution (fixed action set).

**Phase 5 — Workspace-level install (admin).**
- Admin-gated install that applies to all users.

## 11. Open questions

1. Should plugins be allowed to ship **agents** that SYNTH auto-delegates to, or only on explicit command? Recommend: explicit command only for v1.
2. Should the built-in catalog be a static JSON in the repo (like connections) or fetched from a remote index? Recommend: static JSON in repo, updated by PR, to keep the free/no-network baseline.
3. How do we handle plugin **dependencies**? Recommend: fail install if a dependency is missing, with a clear message.
4. Should plugin MCP tools be subject to the same `isReadTool` allow-list as connections? Recommend: yes — a plugin cannot widen read access beyond what the connection allows.
5. Do we need a **plugin sandbox** for UI? Recommend: no UI in v1; only data + remote MCP + fixed hooks.

## 12. What is explicitly out of scope

- Running plugin code on the SYNTH server or in the browser.
- A paid marketplace or billing.
- Auto-delegation to plugin agents.
- Workspace-level install (phase 5).
- Editing plugin-shipped skills (they are read-only).

## 13. First concrete step

Create `lib/plugin-manifest.js` and `test/plugin-manifest.test.js` with manifest parsing and validation, mirroring the style of `lib/connector-catalog.js` and `test/connector-catalog.test.js`. This is the smallest testable unit and unblocks the rest.
