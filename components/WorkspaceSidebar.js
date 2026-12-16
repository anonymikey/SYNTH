'use client';
import { useEffect, useRef, useState } from 'react';
import Personalization from './Personalization';
import {
  MessagePlus, FolderPlus, Search, Palette, Puzzle, Plug, Settings, More, BookOpen, Volume, Edit,
  Activity, Mail, Home, ArrowUpRight, GitHubMark, Close, Pin, Sparkles, Terminal, Chevron, Layers,
} from '../lib/icons';
import { freshBadges, clearBadge } from '../lib/newbadge';

const NEW_KEY = 'synth-sidebar-new-v1';

const MODES = [
  { id: 'chat', label: 'Assistant', title: 'SYNTH ASSISTANT', Icon: Sparkles },
  { id: 'build', label: 'SYNTHCODE', title: 'SYNTHCODE', Icon: Terminal },
];
// Each product has its own tools and its own icons.
const ASSISTANT_TOOLS = [
  { id: 'notifications', label: 'Notifications', Icon: Volume },
  { id: 'style', label: 'Conversation style', Icon: Edit },
];
const CODE_TOOLS = [
  { id: 'designs', label: 'Design systems', Icon: Palette },
  { id: 'skills', label: 'Skills', Icon: Puzzle },
  { id: 'connections', label: 'Connections', Icon: Plug },
  { id: 'plugins', label: 'Plugins', Icon: Layers },
  { id: 'github', label: 'GitHub', Icon: GitHubMark },
];
const LEARN = [
  { label: 'Dev updates', href: '/dev-updates', Icon: BookOpen },
];
const MORE = [
  { label: 'Status', href: '/status', Icon: Activity },
  { label: 'Contact', href: '/contact', Icon: Mail },
  { label: 'Home page', href: '/', Icon: Home },
];

export default function WorkspaceSidebar({
  tab, pinned, peek, drawer, onSelectTab, onNewChat, onNewProject, onOpenSearch,
  onOpenPanel, onOpenSettings, onClose, onTogglePin, onMouseEnter, onMouseLeave,
  onBackgroundEffectChange,
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [newIds, setNewIds] = useState([]);
  const [keyHint, setKeyHint] = useState('Ctrl K');
  const moreWrap = useRef(null);

  // New badges come from this browser and expire on their own.
  useEffect(() => { setNewIds(freshBadges(NEW_KEY, CODE_TOOLS.map((tool) => tool.id))); }, []);

  // The shortcut is Command on Apple devices and Ctrl everywhere else.
  useEffect(() => {
    const nav = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '';
    if (/mac|iphone|ipad|ipod/i.test(nav)) setKeyHint('⌘K');
  }, []);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const onDown = (event) => { if (!moreWrap.current?.contains(event.target)) setMoreOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setMoreOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [moreOpen]);

  const choose = (id) => { onSelectTab(id); setMoreOpen(false); };
  const openTool = (id) => {
    if (newIds.includes(id)) {
      clearBadge(NEW_KEY, id);
      setNewIds((list) => list.filter((value) => value !== id));
    }
    setMoreOpen(false);
    onOpenPanel(id);
  };

  return (
    <aside
      id="sidebar"
      className={'side' + (pinned ? ' pinned' : '') + (peek ? ' peek' : '') + (drawer ? ' drawer-open' : '')}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      aria-label="Workspace sidebar"
    >
      <div className="sidehead">
        <a className="brand" href="/" aria-label="SYNTH home"><img src="/logo-mark.png" alt="" /><span>SYNTH</span></a>
        <button className={'iconbtn sm pinbtn' + (pinned ? ' on' : '')} onClick={onTogglePin} aria-pressed={pinned}
          aria-label={pinned ? 'Unpin sidebar' : 'Pin sidebar'} title={pinned ? 'Unpin sidebar' : 'Pin sidebar'}><Pin /></button>
        <button className="iconbtn sm closebtn" onClick={onClose} aria-label="Close sidebar"><Close /></button>
      </div>

      <div className="sb-actions">
        <button type="button" className="sb-action" onClick={onNewChat}>
          <span className="sb-ico"><MessagePlus /></span><span className="sb-label">New chat</span>
        </button>
        <button type="button" className="sb-action" onClick={onNewProject}>
          <span className="sb-ico"><FolderPlus /></span><span className="sb-label">New project</span>
        </button>
        <button type="button" className="sb-action" onClick={onOpenSearch}>
          <span className="sb-ico"><Search /></span><span className="sb-label">Search</span>
          <kbd className="sb-kbd">{keyHint}</kbd>
        </button>
      </div>

      <div className="sb-modes" role="tablist" aria-label="Workspace mode">
        {MODES.map(({ id, label, title, Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} title={title}
            className={'sb-mode' + (tab === id ? ' on' : '')} onClick={() => choose(id)}>
            <Icon width="17" height="17" /><span>{label}</span>
          </button>
        ))}
      </div>

      <div className="sb-scroll">
        <p className={'sidelabel sb-group' + (tab === 'chat' ? ' on' : '')}><span>SYNTH ASSISTANT</span></p>
        <nav aria-label="SYNTH ASSISTANT tools" className="sb-list">
          {ASSISTANT_TOOLS.map(({ id, label, Icon }) => (
            <button key={id} type="button" className="sb-row sb-row-assistant"
              onClick={() => { setMoreOpen(false); onOpenSettings(id === 'style' ? 'personalization' : 'notification'); }}>
              <span className="sb-ico"><Icon /></span><span className="sb-label">{label}</span>
              <Chevron className="sb-chev" width="14" height="14" />
            </button>
          ))}
        </nav>
        <p className={'sidelabel sb-group' + (tab === 'build' ? ' on' : '')}><span>SYNTHCODE</span></p>
        <nav aria-label="SYNTHCODE tools" className="sb-list">
          {CODE_TOOLS.map(({ id, label, Icon }) => (
            <button key={id} type="button" className="sb-row sb-row-code" onClick={() => openTool(id)}>
              <span className="sb-ico"><Icon /></span><span className="sb-label">{label}</span>
              {newIds.includes(id) && <span className="sb-new">New</span>}
              <Chevron className="sb-chev" width="14" height="14" />
            </button>
          ))}
        </nav>
        <p className="sidelabel">Learn</p>
        <nav aria-label="Learn" className="sb-list">
          {LEARN.map(({ label, href, Icon }) => (
            <a key={href} className="sb-row" href={href}>
              <span className="sb-ico"><Icon /></span><span className="sb-label">{label}</span>
              <ArrowUpRight className="sb-chev" width="14" height="14" />
            </a>
          ))}
        </nav>
      </div>

      <div className="sidefoot sb-foot">
        <Personalization onBackgroundEffectChange={onBackgroundEffectChange} pinned={pinned} onTogglePinned={onTogglePin} />
        <div className="sb-more-wrap" ref={moreWrap}>
          <button type="button" className={'sb-row sb-more' + (moreOpen ? ' on' : '')} aria-haspopup="menu"
            aria-expanded={moreOpen} onClick={() => setMoreOpen((value) => !value)}>
            <span className="sb-ico"><More /></span><span className="sb-label">More</span>
            <Chevron className="sb-chev sb-chev-up" width="14" height="14" />
          </button>
          {moreOpen && (
            <div className="sb-menu" role="menu" aria-label="More workspace links">
              {MORE.map(({ label, href, Icon }) => (
                <a key={href} role="menuitem" href={href} onClick={() => setMoreOpen(false)}>
                  <Icon width="17" height="17" /><span>{label}</span>
                </a>
              ))}
              <button type="button" role="menuitem" className="sb-menu-item" onClick={() => { setMoreOpen(false); onOpenSettings('workspace'); }}>
                <Settings width="17" height="17" /><span>Workspace settings</span>
              </button>
            </div>
          )}
        </div>
        <p className="meta"><i className="dot" />SYNTH Ready to Rock and Roll</p>
      </div>
    </aside>
  );
}
