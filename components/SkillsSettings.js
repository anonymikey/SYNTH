'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Close, Download, Edit, Plus, Trash } from '../lib/icons';
import { SKILL_LIMITS, importSkillFile, skillFile } from '../lib/skills';
import Markdown from './Markdown';

const blankSkill = () => ({ id: '', name: '', description: '', instructions: '', scope: 'personal', enabled: true, version: 1 });

export default function SkillsSettings({ open, onClose, skills = [], canManageWorkspace = false, ownerConfigured = true, persistent = true, loading = false, onReload }) {
  const dialogRef = useRef(null);
  const importRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [editing, setEditing] = useState(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!open) return;
    setEditing(null); setPreview(false); setProblem(''); setNote('');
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

  async function save(skill, { imported = false } = {}) {
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch('/api/skills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: skill.scope, baseVersion: skill.id ? skill.version : 0, imported, skill }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 409) {
        setEditing(null); setPreview(false);
        await onReload?.();
        setProblem(data.error || 'This skill changed since you opened it. Reload the list and try again.');
        return false;
      }
      if (!response.ok || !data.ok) { setProblem(data.error || 'The skill could not be saved.'); return false; }
      await onReload?.();
      setEditing(null); setPreview(false); setNote(`Saved ${data.skill.name} (version ${data.skill.version}).`);
      return true;
    } catch {
      setProblem('The skill could not be saved. Check your connection and try again.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function remove(skill) {
    if (!window.confirm(`Delete the skill “${skill.name}”?`)) return;
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch(`/api/skills?id=${encodeURIComponent(skill.id)}&scope=${encodeURIComponent(skill.scope)}`, { method: 'DELETE' });      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) { setProblem(data.error || 'The skill could not be removed.'); return; }
      await onReload?.();
      setNote(`Removed ${skill.name}.`);
    } catch {
      setProblem('The skill could not be removed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function toggle(skill) {
    const saved = await save({ ...skill, enabled: !skill.enabled });
    if (saved) setNote(`${skill.name} is ${skill.enabled ? 'off' : 'on'}.`);
  }

  async function importFile(file) {
    if (!file) return;
    if (file.size > SKILL_LIMITS.instructions + 4000) { setProblem('That file is too large for a skill.'); return; }
    let text = '';
    try { text = await file.text(); } catch { setProblem('That file could not be read.'); return; }
    const parsed = importSkillFile(text);
    if (!parsed.ok) { setProblem(parsed.error); return; }
    setEditing({ ...blankSkill(), ...parsed.skill });
    setPreview(false);
    setProblem('');
    setNote(`Imported “${parsed.skill.name}”. It is off until you review it. Check the instructions, then enable it in the list.`);
  }

  function exportSkill(skill) {
    const blob = new Blob([skillFile(skill)], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${skill.name}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  return createPortal(
    <div className="builder-settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      <aside id="synthcode-skills" ref={dialogRef} className="builder-settings-panel skills-panel" role="dialog" aria-modal="true" aria-labelledby="skills-title" aria-describedby="skills-description">
        <header className="builder-settings-head">
          <div>
            <span className="builder-settings-kicker">SYNTHCODE</span>
            <h2 id="skills-title">Skills</h2>
            <p id="skills-description">Skills are written instructions. SYNTHCODE sends the full text only when a request matches, or when you pick one with /name. Nothing in a skill runs.</p>
          </div>
          <button type="button" className="iconbtn sm" onClick={onClose} aria-label="Close skills"><Close width="17" height="17" /></button>
        </header>

        <div className="builder-settings-content skills-content">
          {persistent === false && <p className="skills-warning" role="status">Skills stay in memory only. Skills won’t survive a restart; configure persistent storage.</p>}
          {!ownerConfigured && <p className="skills-warning" role="status">Workspace owner is not configured. Set ADMIN_PASSWORD and SYNTH_WORKSPACE_ID on the server to enable workspace skills.</p>}
          {problem && <p className="skills-alert" role="alert">{problem}</p>}
          {note && <p className="skills-note" role="status">{note}</p>}

          {editing ? (
            <form className="skills-editor" onSubmit={(event) => { event.preventDefault(); void save(editing, { imported: editing.needsReview === true }); }}>
              <label>Name
                <input value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} maxLength={SKILL_LIMITS.name} placeholder="habit-reminders" autoComplete="off" />
              </label>
              <small className="skills-hint">Lower-case words with dashes. The name is the /command.</small>
              <label>When to use it
                <input value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} maxLength={SKILL_LIMITS.description} placeholder="Use when the user asks for habit reminders or daily check-ins." />
              </label>
              <label>Instructions (markdown)
                <textarea value={editing.instructions} rows={9} maxLength={SKILL_LIMITS.instructions} onChange={(event) => setEditing({ ...editing, instructions: event.target.value })} placeholder={'# Habit reminders\n\n1. Ask which habits matter.\n2. Add one reminder per habit.'} />
              </label>
              <div className="skills-editor-meta">
                <label>Scope
                  <select value={editing.scope} disabled={busy} onChange={(event) => setEditing({ ...editing, scope: event.target.value })}>
                    <option value="personal">Personal (this browser)</option>
                    <option value="workspace" disabled={!canManageWorkspace}>Workspace (everyone)</option>
                  </select>
                </label>
                <label className="skills-check">
                  <input type="checkbox" checked={editing.enabled !== false} disabled={editing.needsReview === true} onChange={(event) => setEditing({ ...editing, enabled: event.target.checked })} /> Enabled
                </label>
              </div>
              {editing.needsReview === true && <small className="skills-hint skills-review">Review before enabling. This skill came from a file and starts off. Save it, read the text, then turn it on in the list.</small>}
              {!canManageWorkspace && <small className="skills-hint">Only the workspace owner can change a workspace skill.</small>}
              {preview && <div className="skills-preview"><Markdown text={editing.instructions || '_Nothing to preview yet._'} /></div>}
              <div className="skills-editor-actions">
                <button type="button" onClick={() => setPreview((value) => !value)}>{preview ? 'Hide preview' : 'Preview'}</button>
                <button type="button" onClick={() => { setEditing(null); setPreview(false); }}>Cancel</button>
                <button type="submit" className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save skill'}</button>
              </div>
            </form>
          ) : (
            <>
              <div className="skills-toolbar">
                <button type="button" className="primary" onClick={() => { setEditing(blankSkill()); setPreview(false); setProblem(''); setNote(''); }}><Plus width="15" height="15" />New skill</button>
                <button type="button" onClick={() => importRef.current?.click()} disabled={busy}>Import SKILL.md</button>
                <input ref={importRef} type="file" accept=".md,text/markdown,text/plain" hidden aria-label="Import a SKILL.md file" onChange={(event) => { void importFile(event.target.files?.[0]); event.target.value = ''; }} />
              </div>

              {loading && !skills.length && <p className="skills-empty" role="status">Loading skills…</p>}
              {!loading && !skills.length && <p className="skills-empty">No skills yet. Create one, or import a SKILL.md file.</p>}

              <ul className="skills-list">
                {skills.map((skill) => (
                  <li className="skills-row" key={skill.id || skill.name}>
                    <label className="skills-enable">
                      <input type="checkbox" checked={skill.enabled !== false} disabled={busy} onChange={() => { void toggle(skill); }} aria-label={`${skill.enabled === false ? 'Enable' : 'Disable'} ${skill.name}`} />
                    </label>
                    <div className="skills-row-copy">
                      <b>{skill.name}</b>
                      <span>{skill.description}</span>
                      <small>{skill.scope === 'workspace' ? 'Workspace' : 'Personal'} · version {skill.version}{skill.enabled === false ? ' · off' : ''}</small>
                      {skill.needsReview === true && skill.enabled === false && <small className="skills-review">Review before enabling</small>}
                    </div>
                    <div className="skills-row-actions">
                      <button type="button" className="iconbtn sm" onClick={() => { setEditing({ ...blankSkill(), ...skill }); setPreview(false); setProblem(''); setNote(''); }} aria-label={`Edit ${skill.name}`} title="Edit"><Edit width="16" height="16" /></button>
                      <button type="button" className="iconbtn sm" onClick={() => exportSkill(skill)} aria-label={`Export ${skill.name} as SKILL.md`} title="Export SKILL.md"><Download width="16" height="16" /></button>
                      <button type="button" className="iconbtn sm" onClick={() => { void remove(skill); }} disabled={busy} aria-label={`Delete ${skill.name}`} title="Delete"><Trash width="16" height="16" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <footer className="builder-settings-foot">
          <span>Instruction text only. No script runs. Only an enabled skill can be used.</span>
          <button type="button" className="primary settings-done" onClick={onClose}>Done</button>
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
