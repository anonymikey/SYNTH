'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUpRight, Check, Chevron, Close, Command, FileIcon, Lock, Plus, Puzzle, Refresh, Search, Trash } from '../lib/icons';
import { CONNECTOR_ICONS } from '../lib/connector-icons';
import { findConnector } from '../lib/connector-catalog';
import { PLUGIN_SECTIONS, PLUGIN_TABS, findCatalogPlugin, marketplacePage, pluginsFor } from '../lib/plugin-catalog';

// The mark for one plugin: the real brand mark when the directory names a brand, else a small
// colour tile with its initials.
function Tile({ entry, name = '', size = 34 }) {
  const icon = entry?.connector ? CONNECTOR_ICONS[entry.connector] : null;
  const iconUrl = icon ? '' : String(entry?.iconUrl || '');
  const [failed, setFailed] = useState('');
  const showImage = Boolean(iconUrl) && failed !== iconUrl;
  const hasBrand = Boolean(icon) || showImage;
  const text = String(entry?.icon?.text || '').trim();
  const initials = text || String(entry?.displayName || name || '?')
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
  return (
    <span className={'conn-tile plug-tile' + (hasBrand ? '' : ' text') + (showImage ? ' img' : '')} style={{ width: size, height: size, ...(hasBrand ? null : { background: entry?.icon?.color || 'rgba(148,163,184,.22)' }) }} aria-hidden="true">
      {icon
        ? <svg viewBox="0 0 24 24" width={Math.round(size * 0.58)} height={Math.round(size * 0.58)} fill={icon.hex}><path d={icon.d} /></svg>
        : showImage
          ? <img src={iconUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(iconUrl)} />
          : <b style={{ fontSize: Math.max(10, Math.round(size * 0.34)) }}>{initials}</b>}
    </span>
  );
}

const kindLabel = (entry) => (entry?.connector ? 'Connector' : 'Skills');

function hooksOf(components) {
  const map = components && typeof components.hooks === 'object' && !Array.isArray(components.hooks) ? components.hooks : {};
  return Object.entries(map).flatMap(([event, list]) => (Array.isArray(list) ? list : []).map((hook) => ({ ...hook, event })));
}

// The files a plugin holds, as the Files tab shows them. The list is built from the same data the
// store keeps, so it always matches what was installed.
function filesFor(manifest, components) {
  const files = [{ path: 'plugin.json', text: JSON.stringify(manifest, null, 2) }];
  for (const skill of (Array.isArray(components.skills) ? components.skills : [])) {
    if (skill?.name) files.push({ path: `skills/${skill.name}.md`, text: String(skill.instructions || skill.description || '') });
  }
  for (const command of (Array.isArray(components.commands) ? components.commands : [])) {
    if (command?.name) files.push({ path: `commands/${command.name}.md`, text: `---\ndescription: ${command.description || ''}\n---\n\n${command.body || command.instructions || ''}` });
  }
  const hooks = components.hooks;
  if (hooks && typeof hooks === 'object' && Object.keys(hooks).length) files.push({ path: 'hooks.json', text: JSON.stringify(hooks, null, 2) });
  return files;
}

function timeAgo(at) {
  if (!at) return '';
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

export default function PluginsSettings({ open, onClose, plugins = [], canManageWorkspace = false, persistent = true, loading = false, onReload, onOpenConnections, onOpenSkills }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [needsConnection, setNeedsConnection] = useState(false);
  const [note, setNote] = useState('');
  const [installText, setInstallText] = useState('');
  const [showInstall, setShowInstall] = useState(false);
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourcePreview, setSourcePreview] = useState(null);
  const [showSource, setShowSource] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('All');
  const [detail, setDetail] = useState('');
  const [view, setView] = useState('overview');
  const [openItem, setOpenItem] = useState('');
  const [catalog, setCatalog] = useState({ entries: [], updatedAt: 0, live: false, error: '', loading: false });

  useEffect(() => {
    if (!open) return undefined;
    const frame = window.requestAnimationFrame(() => dialogRef.current?.querySelector('button:not(:disabled)')?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setProblem(''); setNote(''); setShowInstall(false); setInstallText(''); setShowSource(false);
    setSourceUrl(''); setSourcePreview(null); setAddOpen(false); setQuery(''); setTab('All');
    setDetail(''); setView('overview'); setOpenItem(''); setNeedsConnection(false);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (detail) { setDetail(''); setView('overview'); setOpenItem(''); return; }
      if (addOpen) { setAddOpen(false); return; }
      closeRef.current?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, detail, addOpen]);

  // The directory is the real Claude plugin list. It is read once when the panel opens.
  async function loadCatalog(force = false) {
    setCatalog((value) => ({ ...value, loading: true }));
    try {
      const response = await fetch(`/api/plugins/catalog${force ? '?refresh=1' : ''}`, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok || !Array.isArray(data.entries)) {
        setCatalog((value) => ({ ...value, loading: false, error: data.error || 'The plugin directory could not be loaded.' }));
        return;
      }
      setCatalog({ entries: data.entries, updatedAt: data.updatedAt || Date.now(), live: Boolean(data.live), error: data.error || '', loading: false });
    } catch {
      setCatalog((value) => ({ ...value, loading: false, error: 'The plugin directory could not be loaded. Check your connection.' }));
    }
  }

  useEffect(() => {
    if (!open) return;
    void loadCatalog(false);
  }, [open]);

  const installedNames = useMemo(() => new Set(plugins.map((plugin) => plugin.name)), [plugins]);
  const results = useMemo(() => pluginsFor(catalog.entries, { tab, query }), [catalog.entries, tab, query]);
  const filtering = Boolean(query.trim()) || tab !== 'All';
  const sections = PLUGIN_SECTIONS
    .map((section) => ({ ...section, items: results.filter((item) => item.section === section.id && !installedNames.has(item.name)) }))
    .filter((section) => section.items.length);

  async function post(body) {
    setBusy(true); setProblem(''); setNote(''); setNeedsConnection(false);
    try {
      const response = await fetch('/api/plugins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        setProblem(data.error || 'The plugin could not be saved.');
        setNeedsConnection(Boolean(data.needsConnection));
        return null;
      }
      await onReload?.();
      return data;
    } catch {
      setProblem('The plugin could not be saved. Check your connection and try again.');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function installCatalog(name) {
    const data = await post({ catalog: name });
    if (data) setNote(`Added ${data.plugin?.displayName || name}. Its commands are now in the composer.`);
  }

  async function install() {
    let body;
    try { body = JSON.parse(installText || '{}'); } catch { setProblem('The plugin data is not valid JSON.'); return; }
    const data = await post(body);
    if (data) { setShowInstall(false); setInstallText(''); setNote(`Installed ${data.plugin.name}.`); }
  }

  // Read a plugin from a link first, then install it. The browser never sends the file body.
  async function readSource() {
    setBusy(true); setProblem(''); setNote(''); setSourcePreview(null);
    try {
      const response = await fetch('/api/plugins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'source', url: sourceUrl.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) { setProblem(data.error || 'The plugin address could not be read.'); return; }
      setSourcePreview(data.source);
    } catch {
      setProblem('The plugin address could not be read. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function installSource() {
    const data = await post({ sourceUrl: sourceUrl.trim() });
    if (data) {
      setShowSource(false); setSourceUrl(''); setSourcePreview(null);
      setNote(`Installed ${data.plugin.name} from the link.`);
    }
  }

  async function toggle(plugin) {
    const data = await post({ action: plugin.enabled === false ? 'enable' : 'disable', name: plugin.name, scope: plugin.scope });
    if (data) setNote(`${plugin.name} is ${plugin.enabled === false ? 'on' : 'off'}.`);
  }

  async function remove(plugin) {
    if (!window.confirm(`Uninstall the plugin “${plugin.name}”?`)) return;
    setBusy(true); setProblem(''); setNote('');
    try {
      const response = await fetch(`/api/plugins?name=${encodeURIComponent(plugin.name)}&scope=${encodeURIComponent(plugin.scope)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) { setProblem(data.error || 'The plugin could not be removed.'); return; }
      await onReload?.();
      if (detail === plugin.name) { setDetail(''); setView('overview'); setOpenItem(''); }
      setNote(`Removed ${plugin.name}.`);
    } catch {
      setProblem('The plugin could not be removed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  function openDetail(name) {
    setProblem(''); setNote(''); setNeedsConnection(false);
    setDetail(name); setView('overview'); setOpenItem('');
  }

  function actionsFor(name) {
    const installed = plugins.find((plugin) => plugin.name === name);
    if (!installed) {
      return (
        <button type="button" className="primary conn-btn" disabled={busy} onClick={() => void installCatalog(name)}>
          <Plus width="14" height="14" />Add
        </button>
      );
    }
    return (
      <>
        <label className="skills-enable plug-switch" title={installed.enabled === false ? 'Enable this plugin' : 'Disable this plugin'}>
          <input type="checkbox" checked={installed.enabled !== false} disabled={busy} onChange={() => { void toggle(installed); }} aria-label={`${installed.enabled === false ? 'Enable' : 'Disable'} ${installed.name}`} />
        </label>
        <button type="button" className="iconbtn sm" onClick={() => { void remove(installed); }} disabled={busy} aria-label={`Uninstall ${installed.name}`} title="Uninstall"><Trash width="15" height="15" /></button>
      </>
    );
  }

  function rows(list) {
    return list.map((plugin) => {
      const entry = findCatalogPlugin(catalog.entries, plugin.name);
      return (
        <li className="plug-row" key={plugin.name}>
          <Tile entry={entry} name={plugin.name} />
          <button type="button" className="plug-copy plug-open-row" onClick={() => openDetail(plugin.name)}>
            <b>{plugin.displayName || plugin.name}{plugin.enabled === false ? <em className="plug-badge off">Off</em> : null}</b>
            <span>{plugin.description || 'No description.'}</span>
            <small>{plugin.scope === 'workspace' ? 'Workspace' : 'Personal'} · v{plugin.pluginVersion || plugin.version}</small>
          </button>
          <div className="plug-row-actions">{actionsFor(plugin.name)}</div>
        </li>
      );
    });
  }

  function cards(list) {
    return list.map((item) => (
      <li className="plug-row" key={item.name}>
        <Tile entry={item} />
        <button type="button" className="plug-copy plug-open-row" onClick={() => openDetail(item.name)}>
          <b>{item.displayName}{item.featured ? <em className="plug-badge">Featured</em> : null}</b>
          <span>{item.description}</span>
          <small>{kindLabel(item)} · by {item.author}</small>
        </button>
        <div className="plug-row-actions">{actionsFor(item.name)}</div>
      </li>
    ));
  }

  function listView() {
    return (
      <div className="plug-page">
        <div className="plug-bar">
          <div className="plug-bar-row">
            <label className="conn-search">
              <Search width="16" height="16" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search plugins" aria-label="Search plugins" autoComplete="off" />
              {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search"><Close width="13" height="13" /></button>}
            </label>
            <div className="plug-add">
              <button type="button" className="primary conn-create" onClick={() => setAddOpen((value) => !value)} aria-expanded={addOpen} aria-haspopup="menu">
                <Plus width="15" height="15" />Add <ArrowDown width="13" height="13" />
              </button>
              {addOpen && (
                <div className="plug-add-menu" role="menu">
                  <button type="button" role="menuitem" onClick={() => { setAddOpen(false); setShowInstall(false); setShowSource(true); }}><ArrowUpRight width="14" height="14" />Install from link</button>
                  <button type="button" role="menuitem" onClick={() => { setAddOpen(false); setShowSource(false); setShowInstall(true); }}><Plus width="14" height="14" />Install from JSON</button>
                </div>
              )}
            </div>
          </div>
          <div className="plug-tabs" role="tablist" aria-label="Plugin kinds">
            {PLUGIN_TABS.map((item) => (
              <button key={item} type="button" role="tab" aria-selected={tab === item} className={'plug-tab' + (tab === item ? ' on' : '')} onClick={() => setTab(item)}>{item}</button>
            ))}
          </div>
          <div className="plug-links">
            <span>Connectors and skills also live in their own panels.</span>
            {onOpenConnections && <button type="button" onClick={() => onOpenConnections()}>Connections <ArrowUpRight width="12" height="12" /></button>}
            {onOpenSkills && <button type="button" onClick={() => onOpenSkills()}>Skills <ArrowUpRight width="12" height="12" /></button>}
          </div>
        </div>

        {persistent === false && <p className="skills-warning" role="status">Plugins stay in memory only.</p>}
        {problem && <p className="skills-alert" role="alert">{problem}</p>}
        {problem && needsConnection && onOpenConnections && (
          <p className="plug-needs"><button type="button" className="conn-btn" onClick={() => onOpenConnections()}>Open Connections <ArrowUpRight width="12" height="12" /></button></p>
        )}
        {note && <p className="skills-note" role="status">{note}</p>}

        {showSource && (
          <div className="skills-editor">
            <label>Plugin link (a plugin.json file or a .zip bundle)
              <input type="url" value={sourceUrl} onChange={(event) => { setSourceUrl(event.target.value); setSourcePreview(null); }} placeholder="https://example.com/my-plugin.zip" />
            </label>
            <p className="skills-empty">SYNTH reads the link on the server. Only https links to public servers are allowed, and the file must be 5 MB or less.</p>
            {sourcePreview && (
              <div className="plugin-source">
                <b>{sourcePreview.manifest?.displayName || sourcePreview.manifest?.name} {sourcePreview.manifest?.version ? `v${sourcePreview.manifest.version}` : ''}</b>
                <span>{sourcePreview.manifest?.description || 'No description.'}</span>
                <div className="plugin-source-facts">
                  <i>{sourcePreview.kind === 'zip' ? 'Zip bundle' : 'Manifest only'}</i>
                  <i>{sourcePreview.counts?.skills || 0} skills</i>
                  <i>{sourcePreview.counts?.commands || 0} commands</i>
                  <i>{sourcePreview.counts?.hooks || 0} hooks</i>
                  <i>{sourcePreview.counts?.servers || 0} servers</i>
                  {sourcePreview.manifest?.author?.name ? <i>by {sourcePreview.manifest.author.name}</i> : null}
                </div>
                {(sourcePreview.warnings || []).map((warning) => <span key={warning} className="skills-warning">{warning}</span>)}
              </div>
            )}
            <div className="skills-editor-actions">
              <button type="button" onClick={() => { setShowSource(false); setSourceUrl(''); setSourcePreview(null); }}>Cancel</button>
              {!sourcePreview && <button type="button" className="primary" disabled={busy || !sourceUrl.trim()} onClick={() => void readSource()}>{busy ? 'Reading…' : 'Check link'}</button>}
              {sourcePreview && <button type="button" className="primary" disabled={busy} onClick={() => void installSource()}>{busy ? 'Installing…' : 'Install'}</button>}
            </div>
          </div>
        )}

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

        {(query.trim() || tab !== 'All') ? (
          <section className="plug-block">
            <div className="plug-block-head"><h3>Results</h3><span>{results.length} plugin{results.length === 1 ? '' : 's'}</span></div>
            {catalog.loading && !results.length && <p className="skills-empty" role="status">Loading the plugin directory…</p>}
            {!catalog.loading && results.length === 0
              ? <p className="skills-empty">No plugin matches “{query || tab}”. Try another word, or install one from a link.</p>
              : <ul className="plug-cards">{cards(results)}</ul>}
          </section>
        ) : (
          <>
            <section className="plug-block">
              <div className="plug-block-head"><h3>Your plugins</h3><span>{plugins.length ? `${plugins.filter((plugin) => plugin.enabled !== false).length} on · ${plugins.length} installed` : 'None yet'}</span></div>
              {loading && !plugins.length && <p className="skills-empty" role="status">Loading plugins…</p>}
              {!loading && !plugins.length && <p className="skills-empty">No plugins added yet. Add one below to give SYNTHCODE new skills and commands.</p>}
              {plugins.length > 0 && <ul className="plug-rows">{rows(plugins)}</ul>}
            </section>

            <div className="plug-sync">
              <span>
                {catalog.loading && !catalog.entries.length ? 'Reading the plugin directory…'
                  : catalog.error ? catalog.error
                  : `Synced from ${catalog.live ? 'the Claude plugin directory' : 'the saved copy'} · ${catalog.entries.length} plugins · ${timeAgo(catalog.updatedAt)}`}
              </span>
              <button type="button" className="conn-btn" disabled={catalog.loading} onClick={() => void loadCatalog(true)}>
                <Refresh width="13" height="13" />{catalog.loading ? 'Syncing…' : 'Sync'}
              </button>
            </div>

            {filtering && !sections.length && <p className="skills-empty">Every plugin in this list is already added.</p>}
            {sections.map((section) => (
              <section className="plug-block" key={section.id}>
                <div className="plug-block-head"><h3>{section.title}</h3><span>{section.items.length}</span></div>
                <ul className="plug-cards">{cards(section.items)}</ul>
              </section>
            ))}
          </>
        )}
      </div>
    );
  }

  function detailView() {
    const entry = findCatalogPlugin(catalog.entries, detail);
    const installed = plugins.find((plugin) => plugin.name === detail) || null;
    if (!entry && !installed) return null;
    const manifest = installed ? {
      name: installed.name,
      displayName: installed.displayName || installed.name,
      version: installed.pluginVersion || String(installed.version || ''),
      description: installed.description || '',
      author: installed.author || null,
      keywords: Array.isArray(installed.keywords) ? installed.keywords : [],
    } : {
      name: entry.name,
      displayName: entry.displayName,
      version: entry.version || '1.0.0',
      description: entry.description,
      author: { name: entry.author },
      keywords: entry.tags,
    };
    const components = installed?.components || {};
    const skills = Array.isArray(components.skills) ? components.skills : [];
    const commands = Array.isArray(components.commands) ? components.commands : [];
    const hooks = hooksOf(components);
    const files = filesFor(manifest, components);
    const connector = entry?.connector ? findConnector(entry.connector) : null;
    const tags = Array.isArray(entry?.tags) && entry.tags.length ? entry.tags : (Array.isArray(manifest.keywords) ? manifest.keywords : []);
    const manifestName = manifest.name;
    const page = entry ? marketplacePage(entry.name) : '';
    const tabs = installed ? ['overview', 'files'] : ['overview'];

    return (
      <div className="plug-detail">
        <button type="button" className="conn-back" onClick={() => { setDetail(''); setView('overview'); setOpenItem(''); }}><Chevron width="15" height="15" /> Plugins</button>

        <div className="plug-hero">
          <Tile entry={entry} name={manifestName} size={54} />
          <div className="plug-hero-copy">
            <h3>{manifest.displayName}{entry?.featured ? <span className="plug-badge">Featured</span> : null}</h3>
            <p>{kindLabel(entry)} · by {manifest.author?.name || (connector ? connector.author : 'this workspace')}</p>
          </div>
          <div className="plug-hero-actions">{actionsFor(manifestName)}</div>
        </div>

        <div className="plug-tabbar" role="tablist" aria-label="Plugin views">
          {tabs.map((item) => (
            <button key={item} type="button" role="tab" aria-selected={view === item} className={view === item ? 'on' : ''} onClick={() => { setView(item); setOpenItem(''); }}>
              {item === 'overview' ? 'Overview' : `Files · ${files.length}`}
            </button>
          ))}
        </div>

        {installed && view === 'files' ? (
          <div className="plug-files">
            {files.map((file) => (
              <div className="plug-file" key={file.path}>
                <button type="button" aria-expanded={openItem === `file:${file.path}`} onClick={() => setOpenItem(openItem === `file:${file.path}` ? '' : `file:${file.path}`)}>
                  <FileIcon width="15" height="15" />
                  <b>{file.path}</b>
                  <small>{file.text.length} chars</small>
                </button>
                {openItem === `file:${file.path}` && <pre>{file.text}</pre>}
              </div>
            ))}
          </div>
        ) : (
          <div className="plug-body">
            <div className="plug-main">
              <p className="plug-desc">{manifest.description || 'No description.'}</p>

              {!installed && (
                <p className="plug-note">Add this plugin to read its files. SYNTH reads the plugin’s own text files and stores them as data. No plugin code runs.</p>
              )}

              {entry?.connector && connector && (
                <div className="plug-connector">
                  <Tile entry={{ connector: entry.connector }} size={34} />
                  <div className="plug-copy">
                    <b>{connector.name}</b>
                    <span>Read-only tools through your saved {connector.name} connection. SYNTH never runs plugin code.</span>
                  </div>
                  {onOpenConnections ? <button type="button" className="conn-btn" onClick={() => onOpenConnections()}>All connectors <ArrowUpRight width="13" height="13" /></button> : null}
                </div>
              )}

              {skills.length > 0 && (
                <section className="plug-section" aria-labelledby="plug-skills-title">
                  <h4 id="plug-skills-title">Skills</h4>
                  <div className="plug-item-list">
                    {skills.map((skill) => {
                      const key = `skill:${skill.name}`;
                      return (
                        <div className="plug-item" key={skill.name}>
                          <button type="button" aria-expanded={openItem === key} onClick={() => setOpenItem(openItem === key ? '' : key)}>
                            <FileIcon width="15" height="15" />
                            <div><b>{skill.name}</b><span>{skill.description}</span></div>
                            <Chevron width="15" height="15" />
                          </button>
                          {openItem === key && <div className="plug-item-body">{skill.instructions || 'No text yet.'}</div>}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {commands.length > 0 && (
                <section className="plug-section" aria-labelledby="plug-commands-title">
                  <h4 id="plug-commands-title">Commands</h4>
                  <div className="plug-item-list">
                    {commands.map((command) => {
                      const key = `command:${command.name}`;
                      return (
                        <div className="plug-item" key={command.name}>
                          <button type="button" aria-expanded={openItem === key} onClick={() => setOpenItem(openItem === key ? '' : key)}>
                            <Command width="15" height="15" />
                            <div><b>/{manifestName}:{command.name}</b><span>{command.description || 'A stored prompt.'}</span></div>
                            <Chevron width="15" height="15" />
                          </button>
                          {openItem === key && <div className="plug-item-body">{command.body || command.instructions}</div>}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {hooks.length > 0 && (
                <section className="plug-section" aria-labelledby="plug-hooks-title">
                  <h4 id="plug-hooks-title">Hooks</h4>
                  <div className="plug-item-list">
                    {hooks.map((hook, index) => (
                      <div className="plug-item" key={`${hook.event}:${index}`}>
                        <div className="plug-item-flat">
                          <Puzzle width="15" height="15" />
                          <div><b>{hook.event}</b><span>{hook.action === 'addContext' ? 'Adds a short context line.' : hook.action === 'requireConfirmation' ? 'Asks for confirmation first.' : hook.action === 'block' ? 'Blocks the action.' : 'Writes a line to the plugin log.'}</span></div>
                          <small>{hook.action}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <aside className="plug-side" aria-label="Plugin details">
              <div className="plug-side-group">
                <b>Developer</b>
                <span>{manifest.author?.name || (connector ? connector.author : 'This workspace')}</span>
              </div>
              <div className="plug-side-group">
                <b>Safety and access</b>
                <ul className="plug-side-list">
                  <li><Check width="13" height="13" /><span>Data only. No plugin code runs on SYNTH.</span></li>
                  <li><Lock width="13" height="13" /><span>{entry?.connector ? 'Read-only tools through your saved connection.' : 'Skills add guidance to a request. They cannot act.'}</span></li>
                  <li><Check width="13" height="13" /><span>Commands insert text. They cannot approve an action.</span></li>
                </ul>
              </div>
              {(page || entry?.homepage || connector?.docs) && (
                <div className="plug-side-group">
                  <b>Source</b>
                  {page && <a href={page} target="_blank" rel="noreferrer noopener">Plugin page on claude.com <ArrowUpRight width="12" height="12" /></a>}
                  {entry?.homepage && <a href={entry.homepage} target="_blank" rel="noreferrer noopener">Developer page <ArrowUpRight width="12" height="12" /></a>}
                  {connector?.docs && <a href={connector.docs} target="_blank" rel="noreferrer noopener">Connector documentation <ArrowUpRight width="12" height="12" /></a>}
                </div>
              )}
              {tags.length > 0 && (
                <div className="plug-side-group">
                  <b>Categories</b>
                  <div className="plug-tags">{tags.map((tag) => <span className="plug-tag" key={tag}>{tag}</span>)}</div>
                </div>
              )}
              <div className="plug-side-group">
                <b>Version</b>
                <span>v{manifest.version || '1.0.0'}{installed ? ` · revision ${installed.revision || installed.version}` : ''}</span>
              </div>
              <div className="plug-side-group">
                <b>Listed</b>
                <span>{entry ? 'Claude plugin directory' : 'Installed from a link or JSON'}</span>
              </div>
              <div className="plug-side-group">
                <b>Contents</b>
                <span>{installed ? `${skills.length} skills · ${commands.length} commands · ${hooks.length} hooks` : 'Read after you add it'}</span>
              </div>
              {manifest.userConfig?.length > 0 && (
                <div className="plug-side-group">
                  <b>Configuration</b>
                  <span>{manifest.userConfig.map((entryItem) => entryItem.label || entryItem.key).join(', ')}</span>
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    );
  }

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="builder-settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      <aside id="synthcode-plugins" ref={dialogRef} className="builder-settings-panel wide plug-panel" role="dialog" aria-modal="true" aria-labelledby="plugins-title" aria-describedby="plugins-description">
        <header className="builder-settings-head">
          <div>
            <span className="builder-settings-kicker">SYNTHCODE</span>
            <h2 id="plugins-title">Plugins</h2>
            <p id="plugins-description">The Claude plugin directory. Plugins add skills, commands and hooks from data only. No plugin code runs on SYNTH.</p>
          </div>
          <button type="button" className="iconbtn sm" onClick={onClose} aria-label="Close plugins"><Close width="17" height="17" /></button>
        </header>

        <div className="builder-settings-content">
          {detail ? detailView() : listView()}
        </div>

        <footer className="builder-settings-foot plug-foot">
          <span>Data only. No code runs. Commands appear in the composer.</span>
          <button type="button" className="primary settings-done" onClick={onClose}>Done</button>
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
