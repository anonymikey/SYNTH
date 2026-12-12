'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Close, Plus, Puzzle, Trash } from '../lib/icons';

export default function PluginsSettings({ open, onClose, plugins = [], canManageWorkspace = false, persistent = true, loading = false, onReload }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const frame = window.requestAnimationFrame(() => dialogRef.current?.querySelector('button:not(:disabled)')?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');
  const [installText, setInstallText] = useState('');
  const [showInstall, setShowInstall] = useState(false);

  useEffect(() => {
    if (!open) return;
    setProblem(''); setNote(''); setShowInstall(false); setInstallText('');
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

  if (!open || typeof document === 'undefined') return null;

  async function install() {
    let body;
    try { body = JSON.parse(installText || '{}'); } catch { setProblem('The plugin data is not valid JSON.'); return; }
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch('/api/plugins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) { setProblem(data.error || 'The plugin could not be installed.'); return; }
      await onReload?.();
      setShowInstall(false); setInstallText('');
      setNote(`Installed ${data.plugin.name}.`);
    } catch {
      setProblem('The plugin could not be installed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function toggle(plugin) {
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch('/api/plugins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: plugin.enabled === false ? 'enable' : 'disable', name: plugin.name, scope: plugin.scope }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) { setProblem(data.error || 'The plugin could not be changed.'); return; }
      await onReload?.();
      setNote(`${plugin.name} is ${plugin.enabled === false ? 'on' : 'off'}.`);
    } catch {
      setProblem('The plugin could not be changed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(plugin) {
    if (!window.confirm(`Uninstall the plugin “${plugin.name}”?`)) return;
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch(`/api/plugins?name=${encodeURIComponent(plugin.name)}&scope=${encodeURIComponent(plugin.scope)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) { setProblem(data.error || 'The plugin could not be removed.'); return; }
      await onReload?.();
      setNote(`Removed ${plugin.name}.`);
    } catch {
      setProblem('The plugin could not be removed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="builder-settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      <aside id="synthcode-plugins" ref={dialogRef} className="builder-settings-panel" role="dialog" aria-modal="true" aria-labelledby="plugins-title" aria-describedby="plugins-description">
        <header className="builder-settings-head">
          <div>
            <span className="builder-settings-kicker">SYNTHCODE</span>
            <h2 id="plugins-title">Plugins</h2>
            <p id="plugins-description">Plugins add tools, skills, commands and hooks from data only. No plugin code runs on SYNTH.</p>
          </div>
          <button type="button" className="iconbtn sm" onClick={onClose} aria-label="Close plugins"><Close width="17" height="17" /></button>
        </header>

        <div className="builder-settings-content">
          {persistent === false && <p className="skills-warning" role="status">Plugins stay in memory only.</p>}
          {problem && <p className="skills-alert" role="alert">{problem}</p>}
          {note && <p className="skills-note" role="status">{note}</p>}

          <div className="skills-toolbar">
            <button type="button" className="primary" onClick={() => setShowInstall((v) => !v)}><Plus width="15" height="15" />Install from JSON</button>
          </div>

          {showInstall && (
            <div className="skills-editor">
              <label>Plugin JSON (manifest + components + config)
                <textarea rows={10} value={installText} onChange={(event) => setInstallText(event.target.value)} placeholder='{"name":"my-plugin","version":"1.0.0",...}' />
              </label>
              <div className="skills-editor-actions">
                <button type="button" onClick={() => { setShowInstall(false); setInstallText(''); }}>Cancel</button>
                <button type="button" className="primary" disabled={busy} onClick={() => void install()}>{busy ? 'Installing…' : 'Install'}</button>
              </div>
            </div>
          )}

          {loading && !plugins.length && <p className="skills-empty" role="status">Loading plugins…</p>}
          {!loading && !plugins.length && <p className="skills-empty">No plugins installed yet. Install one from JSON to add tools, skills, commands and hooks.</p>}

          <ul className="skills-list">
            {plugins.map((plugin) => (
              <li className="skills-row" key={plugin.name}>
                <label className="skills-enable">
                  <input type="checkbox" checked={plugin.enabled !== false} disabled={busy} onChange={() => { void toggle(plugin); }} aria-label={`${plugin.enabled === false ? 'Enable' : 'Disable'} ${plugin.name}`} />
                </label>
                <div className="skills-row-copy">
                  <b><Puzzle width="14" height="14" /> {plugin.displayName || plugin.name}</b>
                  <span>{plugin.description || 'No description.'}</span>
                  <small>{plugin.scope === 'workspace' ? 'Workspace' : 'Personal'} · v{plugin.pluginVersion || plugin.version}{plugin.enabled === false ? ' · off' : ''}{Array.isArray(plugin.configKeys) && plugin.configKeys.length ? ` · ${plugin.configKeys.length} config value${plugin.configKeys.length === 1 ? '' : 's'}` : ''}</small>
                </div>
                <div className="skills-row-actions">
                  <button type="button" className="iconbtn sm" onClick={() => { void remove(plugin); }} disabled={busy} aria-label={`Uninstall ${plugin.name}`} title="Uninstall"><Trash width="16" height="16" /></button>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <footer className="builder-settings-foot">
          <span>Data only. No code runs. Restart may be needed for new tools.</span>
          <button type="button" className="primary settings-done" onClick={onClose}>Done</button>
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
