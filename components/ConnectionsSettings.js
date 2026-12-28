'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Arrow, Check, Chevron, Close, Edit, Chat, Open, Plus, Plug, Search, Trash } from '../lib/icons';
import { CONNECTOR_CATEGORIES, connectorDraft, connectorForConnection, connectorsFor, findConnector } from '../lib/connector-catalog';
import { CONNECTOR_ICONS } from '../lib/connector-icons';

const blankConnection = () => ({
  id: '',
  name: '',
  url: '',
  auth: 'none',
  clientId: '',
  clientSecretEnv: '',
  authorizationEndpoint: '',
  tokenEndpoint: '',
  revocationEndpoint: '',
  scopes: '',
  allowedTools: '',
  access: 'read',
  enabled: true,
  version: 1,
});

const asText = (value) => (Array.isArray(value) ? value.join(', ') : String(value || ''));
const when = (ts) => {
  if (!Number(ts)) return 'never';
  try { return new Date(Number(ts)).toLocaleString(); } catch { return 'unknown'; }
};
const listOf = (value) => (Array.isArray(value) ? value : String(value || '').split(',').map((item) => item.trim()).filter(Boolean));

function accountState(connection, account) {
  if (connection.auth !== 'oauth') return { label: 'No sign-in needed', tone: 'ready' };
  if (account?.status === 'connected') return { label: 'Connected', tone: 'ready' };
  return { label: 'Not connected', tone: 'idle' };
}

// The brand mark. The tile is light so every logo keeps its own colour.
function LogoTile({ icon, size = 40 }) {
  const mark = CONNECTOR_ICONS[icon];
  return (
    <span className="conn-tile" style={{ width: size, height: size }}>
      {mark ? (
        <svg viewBox="0 0 24 24" width={Math.round(size * 0.58)} height={Math.round(size * 0.58)} aria-hidden="true" focusable="false">
          <path d={mark.d} fill={mark.hex} />
        </svg>
      ) : icon === '__custom' ? (
        <Plug width={Math.round(size * 0.58)} height={Math.round(size * 0.58)} />
      ) : (
        <Plus width={Math.round(size * 0.5)} height={Math.round(size * 0.5)} />
      )}
    </span>
  );
}

export default function ConnectionsSettings({
  open,
  onClose,
  connections = [],
  accounts = [],
  audit = [],
  consents = [],
  canManageWorkspace = false,
  ownerConfigured = true,
  tokensReady = true,
  persistent = true,
  loading = false,
  onReload,
}) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!open) return;
    setEditing(null); setDetail(''); setProblem(''); setNote(''); setQuery(''); setCategory('All');
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (editing) { setEditing(null); return; }
      if (detail) { setDetail(''); return; }
      closeRef.current?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, editing, detail]);

  useEffect(() => {
    if (!open) return undefined;
    const frame = window.requestAnimationFrame(() => dialogRef.current?.querySelector('button:not(:disabled)')?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const accountFor = (id) => accounts.find((account) => account.connectionId === id);
  const consentFor = (id) => consents.find((entry) => entry.connectionId === id);

  // One lookup from a catalog entry to the saved connection in this workspace.
  const savedByCatalog = useMemo(() => {
    const map = new Map();
    for (const connection of connections) {
      const entry = connectorForConnection(connection);
      if (entry) map.set(entry.id, connection);
    }
    return map;
  }, [connections]);

  const customConnections = useMemo(
    () => connections.filter((connection) => !connectorForConnection(connection)),
    [connections],
  );

  if (!open || typeof document === 'undefined') return null;

  const shown = connectorsFor({ category, query });

  async function send(body) {
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch('/api/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        setProblem(data.error || 'The connection request failed.');
        return null;
      }
      await onReload?.();
      return data;
    } catch {
      setProblem('The connection request failed. Check your connection and try again.');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save(connection) {
    const payload = {
      ...connection,
      scopes: asText(connection.scopes),
      allowedTools: asText(connection.allowedTools),
    };
    const data = await send({ action: 'save', connection: payload, baseVersion: connection.id ? connection.version : 0 });
    if (data) {
      setEditing(null);
      setNote(`Saved ${data.connection.name}.`);
    }
  }

  async function remove(connection) {
    if (!window.confirm(`Remove the connection “${connection.name}”? Its tools stop at once.`)) return;
    const data = await deleteRequest(connection.id);
    if (data) { setNote(`Removed ${connection.name}.`); setDetail(''); }
  }

  async function deleteRequest(id) {
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch(`/api/connections?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) { setProblem(data.error || 'The connection could not be removed.'); return null; }
      await onReload?.();
      return data;
    } catch {
      setProblem('The connection could not be removed. Check your connection and try again.');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function consent(connection, accept) {
    const data = await send({ action: 'consent', connectionId: connection.id, accept });
    if (data) setNote(accept ? `${connection.name} may now receive your request text.` : `${connection.name} may not receive your request text.`);
  }

  async function kill(connection) {
    const data = await send({ action: 'kill', connectionId: connection.id, killed: connection.killed !== true });
    if (data) setNote(`${connection.name} is ${data.connection.killed ? 'stopped' : 'allowed'} for every call.`);
  }

  async function connect(connection) {
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch('/api/connections/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId: connection.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok || !data.url) { setProblem(data.error || 'The sign-in could not be started.'); return; }
      window.location.assign(data.url);
    } catch {
      setProblem('The sign-in could not be started. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function disconnect(connection) {
    if (!window.confirm(`Disconnect ${connection.name}? The stored sign-in is deleted and revoked.`)) return;
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch(`/api/connections/connect?connectionId=${encodeURIComponent(connection.id)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) { setProblem(data.error || 'This service could not be disconnected.'); return; }
      await onReload?.();
      setNote(`${connection.name} is disconnected${data.revoked ? ' and the token was revoked' : ''}.`);
    } catch {
      setProblem('This service could not be disconnected. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  // Reads the server's own tool list and allows the read-only ones. A write-like name stays out.
  async function learnTools(connection) {
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch('/api/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'tools', connectionId: connection.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) { setProblem(data.error || 'This server did not share its tool list.'); return; }
      const names = (Array.isArray(data.readTools) ? data.readTools : []).map((tool) => tool.name).slice(0, 25);
      if (!names.length) { setProblem('This server offers no read-only tool that SYNTH can allow.'); return; }
      if (!window.confirm(`Allow ${names.length} read tool${names.length === 1 ? '' : 's'} from ${connection.name}?\n\n${names.join(', ')}`)) return;
      const payload = { ...connection, scopes: asText(connection.scopes), allowedTools: names.join(', ') };
      const saved = await send({ action: 'save', connection: payload, baseVersion: connection.version });
      if (saved) setNote(`${saved.connection.name} can now use ${names.length} read tool${names.length === 1 ? '' : 's'}.`);
    } catch {
      setProblem('This server did not share its tool list. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  // GitHub already has its own connection in Settings. The connector card sends the user there
  // instead of asking for a second GitHub app.
  function openGitHubIntegration() {
    window.dispatchEvent(new CustomEvent('synth:open-settings', { detail: { tab: 'integrations' } }));
    onClose?.();
  }

  function addConnector(entry) {
    if (!canManageWorkspace) { setProblem('Only the workspace owner can add a connection.'); return; }
    setProblem(''); setNote('');
    setEditing(connectorDraft(entry));
  }

  function connectEntry(entry) {
    const saved = savedByCatalog.get(entry.id);
    if (saved) return;
    if (!entry.server) {
      setProblem(`${entry.name} does not publish a server address yet. Create a custom connection when it does.`);
      return;
    }
    addConnector(entry);
    setNote(`Add the client id and the server secret name from ${entry.author}, then save.`);
  }

  function renderBadge(connection) {
    if (!connection) return null;
    const state = accountState(connection, accountFor(connection.id));
    return <span className={'conn-badge ' + state.tone}>{state.label}</span>;
  }

  // The management block for a saved connection: sign-in, request text, kill switch, edit, remove.
  function management(connection) {
    const account = accountFor(connection.id);
    const accepted = consentFor(connection.id);
    const state = accountState(connection, account);
    return (
      <section className="conn-manage" aria-label={`Manage ${connection.name}`}>
        <div className="conn-facts">
          <div><b>Status</b><span className={state.tone === 'ready' ? 'conn-ready' : ''}>{state.label}{connection.killed ? ' · stopped' : ''}{connection.enabled === false ? ' · off' : ''}</span></div>
          <div><b>Server</b><span className="conn-url">{connection.url}</span></div>
          <div><b>Allowed tools</b><span>{connection.allowedTools.length ? connection.allowedTools.join(', ') : 'none yet'}</span></div>
          <div><b>Request text</b><span className={accepted ? 'conn-ready' : ''}>{accepted ? 'Allowed to leave SYNTH' : 'Not allowed yet'}</span></div>
          {account?.scopes?.length > 0 && <div><b>Scopes</b><span>{account.scopes.join(', ')}</span></div>}
          {account && <div><b>Last used</b><span>{when(account.lastUsedAt)}</span></div>}
          <div><b>Connection ID</b><span className="conn-url">{connection.id}</span></div>
        </div>
        <div className="conn-actions">
          {connection.auth === 'oauth' && !account && <button type="button" className="primary conn-btn" onClick={() => { void connect(connection); }} disabled={busy || connection.killed}>Connect account</button>}
          {connection.auth === 'oauth' && account && <button type="button" className="conn-btn" onClick={() => { void disconnect(connection); }} disabled={busy}>Disconnect</button>}
          {!accepted && <button type="button" className="conn-btn" onClick={() => { void consent(connection, true); }} disabled={busy || connection.killed}>Allow request text</button>}
          {accepted && <button type="button" className="conn-btn" onClick={() => { void consent(connection, false); }} disabled={busy}>Withdraw</button>}
          <button type="button" className="conn-btn" onClick={() => { void learnTools(connection); }} disabled={busy}>{busy ? 'Reading…' : 'Load read tools'}</button>
          {canManageWorkspace && <button type="button" className="conn-btn" onClick={() => { void kill(connection); }} disabled={busy}>{connection.killed ? 'Allow calls' : 'Stop calls'}</button>}
          {canManageWorkspace && <button type="button" className="iconbtn sm" onClick={() => { setEditing({ ...blankConnection(), ...connection, scopes: asText(connection.scopes), allowedTools: asText(connection.allowedTools) }); setProblem(''); setNote(''); }} aria-label={`Edit ${connection.name}`} title="Edit"><Edit width="16" height="16" /></button>}
          {canManageWorkspace && <button type="button" className="iconbtn sm" onClick={() => { void remove(connection); }} disabled={busy} aria-label={`Remove ${connection.name}`} title="Remove"><Trash width="16" height="16" /></button>}
        </div>
      </section>
    );
  }

  function detailView() {
    const entry = findConnector(detail);
    const connection = entry ? savedByCatalog.get(entry.id) : connections.find((item) => item.id === detail);
    if (!connection && !entry) return null;
    const name = entry?.name || connection.name;
    const blurb = entry?.blurb || `A custom server at ${connection.url}. Read-only tools only, and only the ones you allow.`;
    const categoryLabel = entry?.category || 'Custom';
    const prompts = entry?.prompts || [];
    return (
      <div className="conn-detail">
        <button type="button" className="conn-back" onClick={() => { setDetail(''); setProblem(''); setNote(''); }}><Arrow width="15" height="15" /> All connectors</button>
        <div className="conn-hero">
          <LogoTile icon={entry?.icon} size={56} />
          <h3>{name}</h3>
          <p>{blurb}</p>
          {entry?.setup === 'none' && !connection && <small className="conn-hint">This service does not publish a server address yet. Add a custom connection when it does.</small>}
          {entry?.setupNote && !connection && <small className="conn-hint">{entry.setupNote}</small>}
          <div className="conn-hero-actions">
            {!connection && entry?.id === 'github' && (
              <button type="button" className="primary conn-btn" onClick={openGitHubIntegration}>Use the GitHub integration</button>
            )}
            {!connection && entry?.server && entry?.id !== 'github' && (
              <button type="button" className="primary conn-btn" onClick={() => connectEntry(entry)} disabled={busy || !canManageWorkspace}>Set up</button>
            )}
            {!connection && !entry && <span className="conn-badge ready">Saved</span>}
            {connection && renderBadge(connection)}
          </div>
        </div>

        {prompts.length > 0 && (
          <section className="conn-prompts" aria-labelledby="conn-prompts-heading">
            <h4 id="conn-prompts-heading">Example prompts</h4>
            <ul>
              {prompts.map((prompt) => (
                <li key={prompt}><Chat width="15" height="15" /><span>{prompt}</span></li>
              ))}
            </ul>
          </section>
        )}

        <section className="conn-details" aria-labelledby="conn-details-heading">
          <h4 id="conn-details-heading">Details</h4>
          <div className="conn-facts">
            <div><b>Category</b><span>{categoryLabel}</span></div>
            <div><b>Connector type</b><span>Remote MCP · read-only</span></div>
            <div><b>Author</b><span>{entry?.author || 'This workspace'}</span></div>
            {entry?.server ? <div><b>Server</b><span className="conn-url">{entry.server}</span></div> : null}
            <div><b>Connection ID</b><span className="conn-url">{connection?.id || `catalog:${entry.id}`}</span></div>
            <div className="conn-links"><b>More info</b>
              <span>
                {entry?.website && <a href={entry.website} target="_blank" rel="noreferrer noopener">Website <Open width="12" height="12" /></a>}
                {entry?.docs && <a href={entry.docs} target="_blank" rel="noreferrer noopener">Documentation <Open width="12" height="12" /></a>}
                {entry?.privacy && <a href={entry.privacy} target="_blank" rel="noreferrer noopener">Privacy <Open width="12" height="12" /></a>}
              </span>
            </div>
          </div>
        </section>

        {connection ? management(connection) : entry?.id === 'github' ? (
          <small className="conn-hint">GitHub repositories, imports and pull requests use the SYNTH GitHub App. Connect it once in Settings → Integrations and the same account is used across SYNTH.</small>
        ) : (
          <small className="conn-hint">
            {entry?.setup === 'app'
              ? `${name} needs an app registered in ${entry.author}. Keep its client id here and its secret in the server settings.`
              : 'The owner can add this server with Create.'}
          </small>
        )}
      </div>
    );
  }

  function listView() {
    return (
      <>
        <div className="conn-bar">
        <div className="conn-toolbar">
          <label className="conn-search">
            <Search width="16" height="16" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search connectors" aria-label="Search connectors" autoComplete="off" />
            {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search"><Close width="13" height="13" /></button>}
          </label>
          <button type="button" className="primary conn-create" onClick={() => { setProblem(''); setNote(''); setEditing(blankConnection()); }} disabled={busy || !canManageWorkspace}><Plus width="15" height="15" />Create</button>
        </div>

        <div className="conn-tabs" role="tablist" aria-label="Connector categories">
          {CONNECTOR_CATEGORIES.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={category === tab}
              className={'conn-tab' + (category === tab ? ' on' : '')}
              onClick={() => setCategory(tab)}
            >{tab}</button>
          ))}
        </div>
        </div>

        {category === 'Custom' ? (
          <>
            <p className="conn-hint">A custom connection is any read-only MCP server you approve yourself.</p>
            {customConnections.length > 0 && (
              <ul className="conn-grid">
                {customConnections.map((connection) => (
                  <li key={connection.id} className="conn-card-row">
                    <button type="button" className="conn-card" onClick={() => setDetail(connection.id)}>
                      <LogoTile icon="__custom" />
                      <span className="conn-card-copy">
                        <b>{connection.name}</b>
                        <span>{connection.url}</span>
                      </span>
                      <span className="conn-card-flag">{renderBadge(connection) || <Chevron width="15" height="15" />}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {customConnections.length === 0 && <p className="skills-empty">No custom connection yet.</p>}
          </>
        ) : (
          <>
            {shown.length === 0 && <p className="skills-empty">No connector matches “{query}”. Try another word, or create a custom one.</p>}
            <ul className="conn-grid">
              {shown.map((entry) => {
                const connection = savedByCatalog.get(entry.id);
                return (
                  <li key={entry.id} className="conn-card-row">
                    <button type="button" className="conn-card" onClick={() => { setProblem(''); setNote(''); setDetail(entry.id); }}>
                      <LogoTile icon={entry.icon} />
                      <span className="conn-card-copy">
                        <b>{entry.name}</b>
                        <span>{entry.blurb}</span>
                      </span>
                      {connection
                        ? <span className="conn-card-flag done" title="Added"><Check width="17" height="17" /></span>
                        : <span className="conn-card-flag" aria-hidden="true"><Plus width="17" height="17" /></span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {audit.length > 0 && (
          <section className="conn-audit" aria-labelledby="connections-audit-heading">
            <b id="connections-audit-heading">Recent calls (owner log)</b>
            <ul>
              {audit.slice(0, 8).map((row, index) => (
                <li key={`${row.ts}-${index}`}>
                  <span>{when(row.ts)}</span>
                  <span>{row.who}</span>
                  <span>{row.connection} / {row.tool}</span>
                  <span className={row.status === 'ok' ? 'conn-ready' : 'conn-fail'}>{row.status}</span>
                  <span>{row.bytes} B · {row.ms} ms</span>
                </li>
              ))}
            </ul>
            <small className="skills-hint">Each row has the caller, the connection, the tool, the time, the result size and the status. No arguments, result body or token is kept.</small>
          </section>
        )}
      </>
    );
  }

  function editorView() {
    return (
      <form className="skills-editor" onSubmit={(event) => { event.preventDefault(); void save(editing); }}>
        <button type="button" className="conn-back" onClick={() => setEditing(null)}><Arrow width="15" height="15" /> Back</button>
        <label>Name
          <input value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} maxLength={60} placeholder="team-notes" autoComplete="off" />
        </label>
        <label>Server URL (https only)
          <input value={editing.url} onChange={(event) => setEditing({ ...editing, url: event.target.value })} maxLength={400} placeholder="https://mcp.example.com/mcp" autoComplete="off" inputMode="url" />
        </label>
        <small className="skills-hint">Only a public address on port 443 is allowed. Private, loopback, link-local and metadata addresses are blocked at the call, after a DNS check.</small>
        <div className="skills-editor-meta">
          <label>Sign-in
            <select value={editing.auth} disabled={busy} onChange={(event) => setEditing({ ...editing, auth: event.target.value })}>
              <option value="none">None</option>
              <option value="oauth">OAuth sign-in (PKCE)</option>
            </select>
          </label>
          <label>Access
            <select value="read" disabled>
              <option value="read">Read-only</option>
            </select>
          </label>
          <label className="skills-check">
            <input type="checkbox" checked={editing.enabled !== false} disabled={busy} onChange={(event) => setEditing({ ...editing, enabled: event.target.checked })} /> Enabled
          </label>
        </div>
        <label>Allowed tools (comma separated)
          <input value={asText(editing.allowedTools)} onChange={(event) => setEditing({ ...editing, allowedTools: event.target.value })} maxLength={800} placeholder="notes.list, notes.search" autoComplete="off" />
        </label>
        <small className="skills-hint">A tool that is not on this list is refused, even when the server offers it. Save first, then use Load read tools to fill this from the server.</small>
        {editing.auth === 'oauth' && (
          <>
            <label>OAuth client id
              <input value={editing.clientId} onChange={(event) => setEditing({ ...editing, clientId: event.target.value })} maxLength={200} placeholder="client id from the server" autoComplete="off" />
            </label>
            <label>Server setting that holds the client secret
              <input value={editing.clientSecretEnv} onChange={(event) => setEditing({ ...editing, clientSecretEnv: event.target.value.toUpperCase() })} maxLength={60} placeholder="SYNTH_NOTES_CLIENT_SECRET" autoComplete="off" />
            </label>
            <small className="skills-hint">Add the name only. The secret itself stays in the server environment and is never saved or sent to the browser.</small>
            <label>Authorization endpoint
              <input value={editing.authorizationEndpoint} onChange={(event) => setEditing({ ...editing, authorizationEndpoint: event.target.value })} maxLength={400} placeholder="https://auth.example.com/authorize" autoComplete="off" inputMode="url" />
            </label>
            <label>Token endpoint
              <input value={editing.tokenEndpoint} onChange={(event) => setEditing({ ...editing, tokenEndpoint: event.target.value })} maxLength={400} placeholder="https://auth.example.com/token" autoComplete="off" inputMode="url" />
            </label>
            <label>Revocation endpoint (optional)
              <input value={editing.revocationEndpoint} onChange={(event) => setEditing({ ...editing, revocationEndpoint: event.target.value })} maxLength={400} placeholder="https://auth.example.com/revoke" autoComplete="off" inputMode="url" />
            </label>
            <label>Scopes (comma separated)
              <input value={asText(editing.scopes)} onChange={(event) => setEditing({ ...editing, scopes: event.target.value })} maxLength={400} placeholder="notes.read" autoComplete="off" />
            </label>
            <small className="skills-hint">Ask for the smallest scopes the tools need.</small>
          </>
        )}
        {!canManageWorkspace && <small className="skills-hint">Only the workspace owner can add or change a connection.</small>}
        <div className="skills-editor-actions">
          <button type="button" onClick={() => setEditing(null)}>Cancel</button>
          <button type="submit" className="primary" disabled={busy || !canManageWorkspace}>{busy ? 'Saving…' : 'Save connection'}</button>
        </div>
      </form>
    );
  }

  return createPortal(
    <div className="builder-settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      <aside id="synthcode-connections" ref={dialogRef} className="builder-settings-panel connections-panel" role="dialog" aria-modal="true" aria-labelledby="connections-title" aria-describedby="connections-description">
        <header className="builder-settings-head">
          <div>
            <span className="builder-settings-kicker">SYNTHCODE</span>
            <h2 id="connections-title">Connections</h2>
            <p id="connections-description">Connect an approved service and use its read-only tools. Tool names, descriptions and results are untrusted data. Nothing a tool says can change SYNTH’s rules or start another action.</p>
          </div>
          <button type="button" className="iconbtn sm" onClick={onClose} aria-label="Close connections"><Close width="17" height="17" /></button>
        </header>

        <div className="builder-settings-content skills-content">
          {persistent === false && <p className="skills-warning" role="status">Connections stay in memory only. They won’t survive a restart; configure persistent storage.</p>}
          {tokensReady === false && <p className="skills-warning" role="status">No server token key is set. A sign-in cannot be stored, so OAuth connections cannot be used. The owner must set SYNTH_TOKEN_KEY on the server.</p>}
          {!ownerConfigured && <p className="skills-warning" role="status">Workspace owner is not configured. Set ADMIN_PASSWORD and SYNTH_WORKSPACE_ID on the server to enable workspace connections.</p>}
          {problem && <p className="skills-alert" role="alert">{problem}</p>}
          {note && <p className="skills-note" role="status">{note}</p>}

          {editing ? editorView() : detail ? detailView() : listView()}
        </div>

        <footer className="builder-settings-foot">
          <span>Read-only. The first call needs your acceptance. Every call is shown in the chat and logged.</span>
          <button type="button" className="primary settings-done" onClick={onClose}>Done</button>
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
