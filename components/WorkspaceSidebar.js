'use client';
import { useEffect, useRef, useState } from 'react';
import Personalization from './Personalization';
import {
  MessagePlus, FolderPlus, Search, Palette, Puzzle, Plug, Settings, More, BookOpen, Volume, Edit,
  Activity, Mail, Home, ArrowUpRight, GitHubMark, Close, Pin, Sparkles, Terminal, Chevron, Layers, LogOut,
} from '../lib/icons';
import { freshBadges, clearBadge } from '../lib/newbadge';
import { getProfile } from '../lib/profile-client';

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
  onBackgroundEffectChange, user, chats = [], projects = [], activeChatId = '', activeProjectId = '',
  onOpenChat, onOpenProject, onDeleteChat, onDeleteProject, onRenameChat, onRenameProject,
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [renamingId, setRenamingId] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [newIds, setNewIds] = useState([]);
  const [keyHint, setKeyHint] = useState('Ctrl K');
  const moreWrap = useRef(null);
  const accountEmail = String(user?.email || '').trim();
  const accountInitial = (accountEmail.charAt(0) || 'S').toUpperCase();
  const [profileAvatar, setProfileAvatar] = useState(user?.avatarUrl || '');
  const [profileName, setProfileName] = useState(user?.displayName || '');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const profile = await getProfile();
        if (!active || !profile) return;
        setProfileAvatar(profile.avatar_url || '');
        setProfileName(profile.display_name || '');
      } catch {}
    })();
    const onUpdate = (event) => {
      const detail = event?.detail || {};
      if (Object.prototype.hasOwnProperty.call(detail, 'avatarUrl')) setProfileAvatar(detail.avatarUrl || '');
      if (Object.prototype.hasOwnProperty.call(detail, 'displayName')) setProfileName(detail.displayName || '');
    };
    window.addEventListener('synth:profile-updated', onUpdate);
    return () => { active = false; window.removeEventListener('synth:profile-updated', onUpdate); };
  }, []);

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
        {chats.length > 0 && (
          <>
            <p className="sidelabel">Saved chats</p>
            <nav aria-label="Saved chats" className="sb-list sb-saved">
              {chats.map((chat) => {
                const label = chat.title || 'New chat';
                const editing = renamingId === chat.id;
                return (
                  <div key={chat.id} className={'sb-item' + (activeChatId === chat.id ? ' on' : '')}>
                    {editing ? (
                      <input className="sb-rename-input" value={renameValue} autoFocus
                        onChange={(event) => setRenameValue(event.target.value)}
                        onBlur={() => { if (renameValue.trim()) onRenameChat?.(chat.id, renameValue.trim()); setRenamingId(''); }}
                        onKeyDown={(event) => { if (event.key === 'Enter') { event.currentTarget.blur(); } if (event.key === 'Escape') { setRenamingId(''); } }}
                        aria-label="Rename chat" />
                    ) : (
                      <button type="button" className="sb-row sb-saved-open" onClick={() => onOpenChat?.(chat.id)} title={label} aria-current={activeChatId === chat.id ? 'true' : undefined}>
                        <span className="sb-label">{label}</span>
                      </button>
                    )}
                    {!editing && <button type="button" className="sb-item-rename" onClick={() => { setRenamingId(chat.id); setRenameValue(label); }} aria-label={`Rename chat ${label}`} title="Rename chat"><Edit width="14" height="14" /></button>}
                    <button type="button" className="sb-item-del" onClick={() => onDeleteChat?.(chat.id)} aria-label={`Delete chat ${label}`} title="Delete chat"><Close width="14" height="14" /></button>
                  </div>
                );
              })}
            </nav>
          </>
        )}
        {projects.length > 0 && (
          <>
            <p className="sidelabel">Saved projects</p>
            <nav aria-label="Saved projects" className="sb-list sb-saved">
              {projects.map((project) => {
                const label = project.title || 'New project';
                const editing = renamingId === project.id;
                return (
                  <div key={project.id} className={'sb-item' + (activeProjectId === project.id ? ' on' : '')}>
                    {editing ? (
                      <input className="sb-rename-input" value={renameValue} autoFocus
                        onChange={(event) => setRenameValue(event.target.value)}
                        onBlur={() => { if (renameValue.trim()) onRenameProject?.(project.id, renameValue.trim()); setRenamingId(''); }}
                        onKeyDown={(event) => { if (event.key === 'Enter') { event.currentTarget.blur(); } if (event.key === 'Escape') { setRenamingId(''); } }}
                        aria-label="Rename project" />
                    ) : (
                      <button type="button" className="sb-row sb-saved-open" onClick={() => onOpenProject?.(project.id)} title={label} aria-current={activeProjectId === project.id ? 'true' : undefined}>
                        <span className="sb-label">{label}</span>
                      </button>
                    )}
                    {!editing && <button type="button" className="sb-item-rename" onClick={() => { setRenamingId(project.id); setRenameValue(label); }} aria-label={`Rename project ${label}`} title="Rename project"><Edit width="14" height="14" /></button>}
                    <button type="button" className="sb-item-del" onClick={() => onDeleteProject?.(project.id)} aria-label={`Delete project ${label}`} title="Delete project"><Close width="14" height="14" /></button>
                  </div>
                );
              })}
            </nav>
          </>
        )}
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
        <div className="sb-account">
          <div className="sb-account-id">
            <button type="button" className="sb-avatar-btn" onClick={() => onOpenSettings?.('account')} aria-label="Open profile information" title="Profile">
              {profileAvatar ? <img className="sb-avatar-img" src={profileAvatar} alt="" /> : <span className="sb-avatar" aria-hidden="true">{accountInitial}</span>}
            </button>
            <span className="sb-account-copy">
              <small>Signed in</small>
              <b title={accountEmail}>{profileName || accountEmail || 'SYNTH account'}</b>
            </span>
          </div>
          <form action="/auth/signout" method="post">
            <button type="submit" className="sb-signout" aria-label="Sign out of SYNTH" title="Sign out">
              <LogOut width="16" height="16" /><span>Sign out</span>
            </button>
          </form>
        </div>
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
