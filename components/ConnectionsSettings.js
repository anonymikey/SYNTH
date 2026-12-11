'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Close, Edit, Plus, Trash } from '../lib/icons';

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

function accountState(connection, account) {
  if (connection.auth !== 'oauth') return { label: 'No sign-in needed', tone: 'ready' };
  if (account?.status === 'connected') return { label: 'Connected', tone: 'ready' };
  return { label: 'Not connected', tone: 'idle' };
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
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!open) return;
    setEditing(null); setProblem(''); setNote('');
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeRef.current?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const frame = window.requestAnimationFrame(() => dialogRef.current?.querySelector('button:not(:disabled)')?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const accountFor = (id) => accounts.find((account) => account.connectionId === id);
  const consentFor = (id) => consents.find((entry) => entry.connectionId === id);
  const hostOf = (url) => { try { return new URL(String(url || '')).host; } catch { return 'the server'; } };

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
    if (data) setNote(`Removed ${connection.name}.`);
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

  return createPortal(
    <div className="builder-settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      <aside id="synthcode-connections" ref={dialogRef} className="builder-settings-panel connections-panel" role="dialog" aria-modal="true" aria-labelledby="connections-title" aria-describedby="connections-description">
        <header className="builder-settings-head">
          <div>
            <span className="builder-settings-kicker">SYNTHCODE</span>
            <h2 id="connections-title">Connections</h2>
            <p id="connections-description">Connect an approved MCP server and use its read-only tools. Tool names, descriptions and results are untrusted data. Nothing a tool says can change SYNTH’s rules or start another action.</p>
          </div>
          <button type="button" className="iconbtn sm" onClick={onClose} aria-label="Close connections"><Close width="17" height="17" /></button>
        </header>

        <div className="builder-settings-content skills-content">
          {persistent === false && <p className="skills-warning" role="status">Connections stay in memory only. They won’t survive a restart; configure persistent storage.</p>}
          {tokensReady === false && <p className="skills-warning" role="status">No server token key is set. A sign-in cannot be stored, so OAuth connections cannot be used. The owner must set SYNTH_TOKEN_KEY on the server.</p>}
          {!ownerConfigured && <p className="skills-warning" role="status">Workspace owner is not configured. Set ADMIN_PASSWORD and SYNTH_WORKSPACE_ID on the server to enable workspace connections.</p>}
          {problem && <p className="skills-alert" role="alert">{problem}</p>}
          {note && <p className="skills-note" role="status">{note}</p>}

          {editing ? (
            <form className="skills-editor" onSubmit={(event) => { event.preventDefault(); void save(editing); }}>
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
              <small className="skills-hint">A tool that is not on this list is refused, even when the server offers it.</small>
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
          ) : (
            <>
              <div className="skills-toolbar">
                <button type="button" className="primary" onClick={() => { setEditing(blankConnection()); setProblem(''); setNote(''); }} disabled={busy || !canManageWorkspace}><Plus width="15" height="15" />New connection</button>
                <button type="button" onClick={() => { void onReload?.(); }} disabled={busy || loading}>{loading ? 'Loading…' : 'Reload'}</button>
              </div>
              {!canManageWorkspace && <small className="skills-hint">Only the workspace owner can add a server. Anyone can connect their own account to an approved server.</small>}

              {loading && !connections.length && <p className="skills-empty" role="status">Loading connections…</p>}
              {!loading && !connections.length && <p className="skills-empty">No connections yet. An approved MCP server can share read-only tools such as search or a note list.</p>}

              <ul className="skills-list">
                {connections.map((connection) => {
                  const account = accountFor(connection.id);
                  const state = accountState(connection, account);
                  const accepted = consentFor(connection.id);
                  return (
                    <li className="skills-row" key={connection.id}>
                      <span className={'conn-state ' + state.tone} aria-hidden="true" />
                      <div className="skills-row-copy">
                        <b>{connection.name}{connection.killed ? ' · stopped' : ''}</b>
                        <span className="conn-url">{connection.url}</span>
                        <small>Read-only · {connection.allowedTools.length} tool{connection.allowedTools.length === 1 ? '' : 's'} · {connection.auth === 'oauth' ? 'OAuth' : 'no sign-in'}{connection.enabled === false ? ' · off' : ''}</small>
                        <small className={state.tone === 'ready' ? 'conn-ready' : ''}>{state.label}{account ? ` · last used ${when(account.lastUsedAt)}` : ''}</small>
                        {account?.scopes?.length > 0 && <small>Scopes: {account.scopes.join(', ')}</small>}
                        <small className={accepted ? 'conn-ready' : ''}>This connection sends your request text to {hostOf(connection.url)}. {accepted ? 'Allowed.' : 'Not allowed yet.'}</small>
                      </div>
                      <div className="skills-row-actions">
                        {!accepted && <button type="button" className="conn-btn" onClick={() => { void consent(connection, true); }} disabled={busy || connection.killed}>Allow request text</button>}
                        {accepted && <button type="button" className="conn-btn" onClick={() => { void consent(connection, false); }} disabled={busy}>Withdraw</button>}
                        {connection.auth === 'oauth' && !account && <button type="button" className="conn-btn" onClick={() => { void connect(connection); }} disabled={busy || connection.killed}>Connect</button>}
                        {connection.auth === 'oauth' && account && <button type="button" className="conn-btn" onClick={() => { void disconnect(connection); }} disabled={busy}>Disconnect</button>}
                        {canManageWorkspace && <button type="button" className="conn-btn" onClick={() => { void kill(connection); }} disabled={busy}>{connection.killed ? 'Allow' : 'Stop'}</button>}
                        {canManageWorkspace && <button type="button" className="iconbtn sm" onClick={() => { setEditing({ ...blankConnection(), ...connection, scopes: asText(connection.scopes), allowedTools: asText(connection.allowedTools) }); setProblem(''); setNote(''); }} aria-label={`Edit ${connection.name}`} title="Edit"><Edit width="16" height="16" /></button>}
                        {canManageWorkspace && <button type="button" className="iconbtn sm" onClick={() => { void remove(connection); }} disabled={busy} aria-label={`Remove ${connection.name}`} title="Remove"><Trash width="16" height="16" /></button>}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {audit.length > 0 && (
                <section className="conn-audit" aria-labelledby="connections-audit-heading">
                  <b id="connections-audit-heading">Recent calls (owner log)</b>
                  <ul>
                    {audit.slice(0, 12).map((row, index) => (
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
          )}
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
