'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Close, Download, Edit, Plus, Star, Trash } from '../lib/icons';
import {
  APPROVED_FONTS,
  COMPONENT_KEYS,
  DESIGN_LIMITS,
  DESIGN_ROLES,
  DESIGN_VARIANTS,
  SYNTH_DESIGN_SYSTEM,
  contrastReport,
  designCss,
  designFile,
  normalizeDesignSystem,
  parseColor,
  parseDesignFile,
  toHex,
} from '../lib/design-tokens';

const blankSystem = () => ({
  id: '',
  name: '',
  description: '',
  scope: 'personal',
  version: 1,
  colors: {
    light: { ...SYNTH_DESIGN_SYSTEM.colors.light },
    dark: { ...SYNTH_DESIGN_SYSTEM.colors.dark },
  },
  type: { ...SYNTH_DESIGN_SYSTEM.type, weights: { ...SYNTH_DESIGN_SYSTEM.type.weights } },
  spacing: { ...SYNTH_DESIGN_SYSTEM.spacing },
  radius: { ...SYNTH_DESIGN_SYSTEM.radius },
  shadow: { ...SYNTH_DESIGN_SYSTEM.shadow },
  components: { ...SYNTH_DESIGN_SYSTEM.components },
});

const hexOf = (value) => {
  const parsed = parseColor(value);
  return parsed ? toHex(parsed) : '#000000';
};

// The preview document holds only generated CSS and fixed sample markup. No script runs.
function previewHtml(css) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
${css}
*{box-sizing:border-box}
body{margin:0;padding:18px;background:var(--color-background);color:var(--color-text);font-family:var(--font-family);font-size:var(--font-size-1);line-height:1.5}
h3{margin:0 0 var(--space-2);font-size:var(--font-size-3);font-weight:var(--font-weight-bold)}
p{margin:0 0 var(--space-3);color:var(--color-muted)}
.row{display:flex;flex-wrap:wrap;gap:var(--space-2);margin-bottom:var(--space-4)}
button{font:inherit;padding:var(--space-2) var(--space-3);border:0;border-radius:var(--radius-md);background:var(--color-primary);color:var(--color-background);cursor:pointer}
button.ghost{background:transparent;color:var(--color-text);border:1px solid var(--color-muted)}
input{font:inherit;width:100%;padding:var(--space-2);border:1px solid var(--color-muted);border-radius:var(--radius-sm);background:var(--color-surface);color:var(--color-text)}
.card{margin-bottom:var(--space-4);padding:var(--space-3);border-radius:var(--radius-md);background:var(--color-surface);box-shadow:var(--shadow-sm)}
table{width:100%;border-collapse:collapse;background:var(--color-surface);border-radius:var(--radius-md);overflow:hidden}
th,td{text-align:left;padding:var(--space-2);border-bottom:1px solid var(--color-muted)}
th{color:var(--color-muted);font-weight:var(--font-weight-normal)}
.badge{display:inline-block;padding:2px var(--space-2);border-radius:var(--radius-sm);background:var(--color-accent);color:var(--color-background);font-size:var(--font-size-1)}
</style></head><body>
<h3>Heading level three</h3>
<p>Body text uses the muted colour. The card below shows the surface colour and the small shadow.</p>
<div class="row"><button type="button">Primary action</button><button type="button" class="ghost">Secondary</button><span class="badge">Accent</span></div>
<div class="card"><label for="preview-input">Email address</label><input id="preview-input" value="hello@example.com" readonly></div>
<table><thead><tr><th>Name</th><th>Status</th></tr></thead><tbody><tr><td>First row</td><td>Active</td></tr><tr><td>Second row</td><td>Paused</td></tr></tbody></table>
</body></html>`;
}

export default function DesignSystemsSettings({
  open,
  onClose,
  systems = [],
  canManageWorkspace = false,
  ownerConfigured = true,
  persistent = true,
  loading = false,
  onReload,
  projectChoice = 'synth',
  onChooseProject,
  githubProject = false,
  githubOptIn = false,
  onToggleGitHubOptIn,
}) {
  const dialogRef = useRef(null);
  const importRef = useRef(null);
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

  const draft = useMemo(() => {
    if (!editing) return null;
    // The preview runs on the tokens alone, so it shows before the name is typed.
    const check = normalizeDesignSystem({
      ...editing,
      name: editing.name || 'preview-system',
      description: editing.description || 'Preview of the current tokens.',
      id: editing.id || '',
      version: editing.version || 1,
    });
    if (!check.ok) return { error: check.error, system: null, report: null };
    return { error: '', system: check.system, report: contrastReport(check.system) };
  }, [editing]);

  if (!open || typeof document === 'undefined') return null;

  async function send(body) {
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch('/api/design-systems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 409 && data.conflict) {
        setEditing(null);
        await onReload?.();
        setProblem(data.error || 'This design system changed since you opened it. Reload the list and try again.');
        return null;
      }
      if (!response.ok || !data.ok) { setProblem(data.error || 'The design system could not be saved.'); return null; }
      await onReload?.();
      return data;
    } catch {
      setProblem('The design system could not be saved. Check your connection and try again.');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save(system) {
    const data = await send({ scope: system.scope, baseVersion: system.id ? system.version : 0, system });
    if (!data) return;
    setEditing(null);
    setNote(`Saved ${data.system.name} (version ${data.system.version}).`);
  }

  async function remove(system) {
    if (!window.confirm(`Delete the design system “${system.name}”?`)) return;
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch(`/api/design-systems?id=${encodeURIComponent(system.id)}&scope=${encodeURIComponent(system.scope)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) { setProblem(data.error || 'The design system could not be removed.'); return; }
      await onReload?.();
      setNote(`Removed ${system.name}.`);
    } catch {
      setProblem('The design system could not be removed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function makeDefault(system) {
    const data = await send({ setDefault: true, id: system.id, scope: system.scope });
    if (data) setNote(`${system.name} is now the ${system.scope} default.`);
  }

  async function importFile(file) {
    if (!file) return;
    if (file.size > 20000) { setProblem('That file is too large for a design system.'); return; }
    let text = '';
    try { text = await file.text(); } catch { setProblem('That file could not be read.'); return; }
    const parsed = parseDesignFile(text);
    if (!parsed.ok) { setProblem(parsed.error); return; }
    setEditing({ ...blankSystem(), ...parsed.system });
    setProblem('');
    setNote('Loaded from the file. Check it, then save.');
  }

  function exportSystem(system) {
    const blob = new Blob([designFile(system)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${system.name}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function setColor(variant, role, value) {
    setEditing((current) => ({
      ...current,
      colors: { ...current.colors, [variant]: { ...current.colors[variant], [role]: value } },
    }));
  }

  function useSuggestion(pair) {
    setColor(pair.variant, pair.fg, pair.suggestion);
  }

  const projectValue = projectChoice || 'synth';

  return createPortal(
    <div className="builder-settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      <aside id="synthcode-design-systems" ref={dialogRef} className="builder-settings-panel designs-panel" role="dialog" aria-modal="true" aria-labelledby="designs-title" aria-describedby="designs-description">
        <header className="builder-settings-head">
          <div>
            <span className="builder-settings-kicker">SYNTHCODE</span>
            <h2 id="designs-title">Design systems</h2>
            <p id="designs-description">A design system is data: colours, type, spacing, radius, shadows and short component rules. SYNTHCODE turns it into CSS variables. Nothing in it runs.</p>
          </div>
          <button type="button" className="iconbtn sm" onClick={onClose} aria-label="Close design systems"><Close width="17" height="17" /></button>
        </header>

        <div className="builder-settings-content designs-content">
          {persistent === false && <p className="skills-warning" role="status">Design systems stay in memory only. They won’t survive a restart; configure persistent storage.</p>}
          {!ownerConfigured && <p className="skills-warning" role="status">Workspace owner is not configured. Set ADMIN_PASSWORD and SYNTH_WORKSPACE_ID on the server to enable workspace design systems.</p>}
          {problem && <p className="skills-alert" role="alert">{problem}</p>}
          {note && <p className="skills-note" role="status">{note}</p>}

          {!editing && (
            <section className="designs-project" aria-labelledby="designs-project-heading">
              <label id="designs-project-heading" htmlFor="designs-project-choice">This project uses</label>
              <select id="designs-project-choice" value={projectValue} disabled={busy} onChange={(event) => onChooseProject?.(event.target.value)}>
                <option value="synth">SYNTH default</option>
                {systems.map((system) => (
                  <option key={system.id} value={system.id}>{system.name}{system.scope === 'workspace' ? ' (workspace)' : ''}{system.isDefault ? ' · default' : ''}</option>
                ))}
              </select>
              {githubProject && (
                <label className="skills-check designs-optin">
                  <input type="checkbox" checked={githubOptIn === true} disabled={busy} onChange={(event) => onToggleGitHubOptIn?.(event.target.checked)} />
                  Apply this system to the imported repository
                </label>
              )}
              <small className="skills-hint">{githubProject && !githubOptIn
                ? 'An imported repository keeps its own styles until you opt in.'
                : 'SYNTHCODE writes these variables into the project CSS and uses them for every colour, spacing and radius.'}</small>
            </section>
          )}

          {editing ? (
            <form className="designs-editor" onSubmit={(event) => { event.preventDefault(); void save(editing); }}>
              <div className="designs-editor-top">
                <label>Name
                  <input value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} maxLength={DESIGN_LIMITS.name} placeholder="ocean-blue" autoComplete="off" />
                </label>
                <label>Description
                  <input value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} maxLength={DESIGN_LIMITS.description} placeholder="Calm blue surfaces with a warm accent." />
                </label>
              </div>

              <fieldset className="designs-colors">
                <legend>Colours</legend>
                <div className="designs-color-grid">
                  {DESIGN_VARIANTS.map((variant) => (
                    <div key={variant} className="designs-color-column">
                      <b>{variant === 'light' ? 'Light' : 'Dark'}</b>
                      {DESIGN_ROLES.map((role) => (
                        <div key={role} className="designs-color-row">
                          <span>{role}</span>
                          <input type="color" aria-label={`${variant} ${role} colour picker`} value={hexOf(editing.colors[variant][role])} onChange={(event) => setColor(variant, role, event.target.value)} />
                          <input className="designs-color-text" aria-label={`${variant} ${role} colour value`} value={editing.colors[variant][role]} maxLength={40} onChange={(event) => setColor(variant, role, event.target.value)} />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </fieldset>

              <fieldset className="designs-scale">
                <legend>Type, spacing, radius and shadow</legend>
                <div className="designs-scale-grid">
                  <label>Font
                    <select value={editing.type.fontFamily} onChange={(event) => setEditing({ ...editing, type: { ...editing.type, fontFamily: event.target.value } })}>
                      <option value="system">System stack</option>
                      <option value="sans">Sans stack</option>
                      <option value="serif">Serif stack</option>
                      <option value="mono">Mono stack</option>
                      {Object.keys(APPROVED_FONTS).map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </label>
                  <label>Base size
                    <input value={editing.type.base} maxLength={8} onChange={(event) => setEditing({ ...editing, type: { ...editing.type, base: event.target.value } })} placeholder="16px" />
                  </label>
                  <label>Type scale
                    <input type="number" min="1" max="2" step="0.05" value={editing.type.scale} onChange={(event) => setEditing({ ...editing, type: { ...editing.type, scale: Number(event.target.value) } })} />
                  </label>
                  <label>Normal weight
                    <input type="number" min="100" max="900" step="100" value={editing.type.weights.normal} onChange={(event) => setEditing({ ...editing, type: { ...editing.type, weights: { ...editing.type.weights, normal: Number(event.target.value) } } })} />
                  </label>
                  <label>Bold weight
                    <input type="number" min="100" max="900" step="100" value={editing.type.weights.bold} onChange={(event) => setEditing({ ...editing, type: { ...editing.type, weights: { ...editing.type.weights, bold: Number(event.target.value) } } })} />
                  </label>
                  <label>Spacing unit
                    <input value={editing.spacing.unit} maxLength={8} onChange={(event) => setEditing({ ...editing, spacing: { ...editing.spacing, unit: event.target.value } })} placeholder="4px" />
                  </label>
                  <label>Spacing steps
                    <input type="number" min="3" max={DESIGN_LIMITS.spaceSteps} step="1" value={editing.spacing.steps} onChange={(event) => setEditing({ ...editing, spacing: { ...editing.spacing, steps: Number(event.target.value) } })} />
                  </label>
                  {['sm', 'md', 'lg'].map((key) => (
                    <label key={`radius-${key}`}>Radius {key}
                      <input value={editing.radius[key]} maxLength={8} onChange={(event) => setEditing({ ...editing, radius: { ...editing.radius, [key]: event.target.value } })} />
                    </label>
                  ))}
                  {['sm', 'md', 'lg'].map((key) => (
                    <label key={`shadow-${key}`}>Shadow {key}
                      <input value={editing.shadow[key]} maxLength={80} onChange={(event) => setEditing({ ...editing, shadow: { ...editing.shadow, [key]: event.target.value } })} />
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="designs-rules">
                <legend>Component rules (short guidance)</legend>
                {COMPONENT_KEYS.map((key) => (
                  <label key={key}>{key}
                    <input value={editing.components[key]} maxLength={DESIGN_LIMITS.rule} onChange={(event) => setEditing({ ...editing, components: { ...editing.components, [key]: event.target.value } })} />
                  </label>
                ))}
              </fieldset>

              <div className="designs-preview-wrap">
                <div className="designs-preview-head"><b>Live preview</b><small>Sandboxed frame · no scripts</small></div>
                {draft?.error
                  ? <p className="skills-alert" role="alert">{draft.error}</p>
                  : <iframe className="designs-preview" title="Design system preview" sandbox="" srcDoc={previewHtml(designCss(draft.system))} />}
              </div>

              <div className="designs-contrast">
                <div className="designs-preview-head">
                  <b>Contrast check (WCAG AA 4.5:1)</b>
                  <small>{draft?.report ? (draft.report.pass ? 'All pairs pass' : `${draft.report.failures} pair${draft.report.failures === 1 ? '' : 's'} fail`) : 'Waiting for valid values'}</small>
                </div>
                {draft?.report && (
                  <ul className="designs-contrast-list">
                    {draft.report.pairs.map((pair) => (
                      <li key={`${pair.variant}-${pair.fg}-${pair.bg}`} className={pair.pass ? 'pass' : 'fail'}>
                        <span>{pair.label}</span>
                        <b>{pair.ratio.toFixed(2)}:1</b>
                        {!pair.pass && <button type="button" onClick={() => useSuggestion(pair)}>Use {pair.suggestion}</button>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="skills-editor-meta">
                <label>Scope
                  <select value={editing.scope} disabled={busy} onChange={(event) => setEditing({ ...editing, scope: event.target.value })}>
                    <option value="personal">Personal (this browser)</option>
                    <option value="workspace" disabled={!canManageWorkspace}>Workspace (everyone)</option>
                  </select>
                </label>
              </div>
              {!canManageWorkspace && <small className="skills-hint">Only the workspace owner can change a workspace design system.</small>}
              <div className="skills-editor-actions">
                <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" className="primary" disabled={busy || !draft || Boolean(draft.error)}>{busy ? 'Saving…' : 'Save design system'}</button>
              </div>
            </form>
          ) : (
            <>
              <div className="skills-toolbar">
                <button type="button" className="primary" onClick={() => { setEditing(blankSystem()); setProblem(''); setNote(''); }}><Plus width="15" height="15" />New design system</button>
                <button type="button" onClick={() => importRef.current?.click()} disabled={busy}>Import JSON</button>
                <input ref={importRef} type="file" accept=".json,application/json" hidden aria-label="Import a design system JSON file" onChange={(event) => { void importFile(event.target.files?.[0]); event.target.value = ''; }} />
              </div>

              {loading && !systems.length && <p className="skills-empty" role="status">Loading design systems…</p>}
              {!loading && !systems.length && <p className="skills-empty">No design systems yet. Create one, or import a JSON file.</p>}

              <ul className="skills-list">
                {systems.map((system) => {
                  const report = contrastReport(system);
                  return (
                    <li className="skills-row" key={system.id || system.name}>
                      <div className="skills-row-copy">
                        <b>{system.name}</b>
                        <span>{system.description}</span>
                        <small>{system.scope === 'workspace' ? 'Workspace' : 'Personal'} · version {system.version}{system.isDefault ? ' · default' : ''}</small>
                        <small className={report.pass ? 'designs-ok' : 'designs-bad'}>{report.pass ? 'Contrast passes AA' : `Contrast fails in ${report.failures} pair${report.failures === 1 ? '' : 's'}`}</small>
                      </div>
                      <div className="skills-row-actions">
                        <button type="button" className="iconbtn sm" onClick={() => { setEditing({ ...blankSystem(), ...system }); setProblem(''); setNote(''); }} aria-label={`Edit ${system.name}`} title="Edit"><Edit width="16" height="16" /></button>
                        <button type="button" className="iconbtn sm" onClick={() => { setEditing({ ...blankSystem(), ...system, id: '', name: `${system.name}-copy`, version: 1 }); setProblem(''); setNote(''); }} aria-label={`Duplicate ${system.name}`} title="Duplicate"><Plus width="16" height="16" /></button>
                        <button type="button" className="iconbtn sm" onClick={() => exportSystem(system)} aria-label={`Export ${system.name} as JSON`} title="Export JSON"><Download width="16" height="16" /></button>
                        <button type="button" className="iconbtn sm" onClick={() => { void makeDefault(system); }} disabled={busy || !report.pass || system.isDefault} aria-label={`Set ${system.name} as default`} title={report.pass ? 'Set as default' : 'Fix the contrast before you set this as default'}><Star width="16" height="16" /></button>
                        <button type="button" className="iconbtn sm" onClick={() => { void remove(system); }} disabled={busy} aria-label={`Delete ${system.name}`} title="Delete"><Trash width="16" height="16" /></button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        <footer className="builder-settings-foot">
          <span>Data only. SYNTHCODE generates CSS variables from checked values. No font file is loaded.</span>
          <button type="button" className="primary settings-done" onClick={onClose}>Done</button>
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
