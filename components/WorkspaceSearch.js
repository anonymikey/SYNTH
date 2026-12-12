'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { updates, formatDate } from '../app/dev-updates/data';
import {
  MessagePlus, FolderPlus, Sparkles, Terminal, Palette, Puzzle, Plug, Settings, Volume,
  BookOpen, Activity, Mail, Home, Search, Close, GitHubMark,
} from '../lib/icons';

const ACTIONS = [
  { id: 'new-chat', label: 'New chat', hint: 'Start a fresh SYNTH ASSISTANT conversation', Icon: MessagePlus, keywords: 'assistant chat reset clear' },
  { id: 'new-project', label: 'New project', hint: 'Start a fresh SYNTHCODE project', Icon: FolderPlus, keywords: 'build code project reset clear' },
  { id: 'mode-chat', label: 'Open SYNTH ASSISTANT', hint: 'Switch workspace mode', Icon: Sparkles, keywords: 'assistant mode tab' },
  { id: 'mode-build', label: 'Open SYNTHCODE', hint: 'Switch workspace mode', Icon: Terminal, keywords: 'build code mode tab' },
  { id: 'designs', label: 'Design systems', hint: 'Colors, type and components for SYNTHCODE', Icon: Palette, keywords: 'theme tokens palette style' },
  { id: 'skills', label: 'Skills', hint: 'Reusable SYNTHCODE instructions', Icon: Puzzle, keywords: 'skill prompt instruction' },
  { id: 'connections', label: 'Connections', hint: 'Services SYNTHCODE can use', Icon: Plug, keywords: 'integration service account' },
  { id: 'github', label: 'GitHub', hint: 'Connect and manage repositories', Icon: GitHubMark, keywords: 'repo repository git import' },
  { id: 'settings', label: 'Settings', hint: 'Appearance, theme and workspace', Icon: Settings, keywords: 'theme accent font wallpaper preferences' },
  { id: 'notifications', label: 'Notification settings', hint: 'Task alerts and sounds', Icon: Volume, keywords: 'alerts sounds push' },
  { id: 'dev-updates', label: 'Dev updates', hint: 'What is new in SYNTH', href: '/dev-updates', Icon: BookOpen, keywords: 'changelog news release' },
  { id: 'status', label: 'Status', hint: 'Service health', href: '/status', Icon: Activity, keywords: 'health uptime' },
  { id: 'contact', label: 'Contact', hint: 'Send a message', href: '/contact', Icon: Mail, keywords: 'support email' },
  { id: 'home', label: 'Home page', hint: 'Back to the SYNTH home page', href: '/', Icon: Home, keywords: 'landing site' },
];

export default function WorkspaceSearch({ open, onClose, onRun }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const router = useRouter();
  const input = useRef(null);
  const list = useRef(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (text) => !q || text.toLowerCase().includes(q);
    const actions = ACTIONS
      .filter((item) => match(item.label) || match(item.hint) || match(item.keywords || ''))
      .map((item) => ({ key: 'action:' + item.id, id: item.id, label: item.label, hint: item.hint, Icon: item.Icon, href: item.href }));
    const entries = updates
      .filter((item) => item.published)
      .filter((item) => match(item.title) || match(item.summary) || item.tags.some((tag) => match(tag)))
      .map((item) => ({
        key: 'update:' + item.slug,
        label: item.title,
        hint: `${formatDate(item.date)} · ${item.tags.join(', ')}`,
        Icon: BookOpen,
        href: `/dev-updates/${item.slug}`,
      }));
    return [...actions, ...entries];
  }, [query]);

  useEffect(() => { setActive(0); }, [query]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key === 'ArrowDown') { event.preventDefault(); setActive((index) => results.length ? (index + 1) % results.length : 0); return; }
      if (event.key === 'ArrowUp') { event.preventDefault(); setActive((index) => results.length ? (index - 1 + results.length) % results.length : 0); return; }
      if (event.key === 'Enter') {
        const item = results[active];
        if (!item) return;
        event.preventDefault();
        run(item);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, results, active]);

  useEffect(() => {
    list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function run(item) {
    onClose();
    if (item.href) { router.push(item.href); return; }
    onRun(item.id);
  }

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="ws-search" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="ws-search-panel" role="dialog" aria-modal="true" aria-label="Search the SYNTH workspace">
        <div className="ws-search-field">
          <Search width="19" height="19" aria-hidden="true" />
          <input ref={input} value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Search actions, tools and dev updates…" aria-label="Search the SYNTH workspace"
            aria-controls="ws-search-results" aria-activedescendant={results[active] ? 'ws-' + results[active].key.replace(/[^a-z0-9-]/gi, '-') : undefined} />
          <button type="button" className="iconbtn sm ws-search-close" onClick={onClose} aria-label="Close search"><Close width="17" height="17" /></button>
        </div>
        <div className="ws-search-list" id="ws-search-results" role="listbox" aria-label="Search results" ref={list}>
          {results.length === 0 && <p className="ws-search-empty">No match for “{query.trim()}”. Try “design”, “GitHub” or “new chat”.</p>}
          {results.map((item, index) => (
            <button key={item.key} id={'ws-' + item.key.replace(/[^a-z0-9-]/gi, '-')} type="button" role="option"
              aria-selected={index === active} data-active={index === active}
              className="ws-search-item" onMouseEnter={() => setActive(index)} onClick={() => run(item)}>
              <span className="sb-ico"><item.Icon /></span>
              <span className="ws-search-copy"><b>{item.label}</b><small>{item.hint}</small></span>
              {item.href && <span className="ws-search-go" aria-hidden="true">↵</span>}
            </button>
          ))}
        </div>
        <footer className="ws-search-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>esc</kbd> close</span>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
