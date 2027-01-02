'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Chat from '../../components/Chat';
import Builder from '../../components/Builder';
import { Menu, Panel, Search } from '../../lib/icons';
import WorkspaceSidebar from '../../components/WorkspaceSidebar';
import WorkspaceSearch from '../../components/WorkspaceSearch';
import CapabilityBanner from '../../components/CapabilityBanner';
import MaintenanceBanner from '../../components/MaintenanceBanner';
import NotificationManager from '../../components/NotificationManager';
import WorkspaceBackground from '../../components/WorkspaceBackground';
import { listSaved, loadSaved, deleteSaved, updateSaved } from '../../lib/saved-client';
import { getProfile } from '../../lib/profile-client';
import FirstRunChecklist from '../../components/FirstRunChecklist';
import OnboardingTour from '../../components/OnboardingTour';

const PIN_KEY = 'synth-sidebar-pinned';

export default function WorkspaceClient({ user }) {
  const [profileAvatar, setProfileAvatar] = useState(user?.avatarUrl || '');
  const [profileName, setProfileName] = useState(user?.displayName || '');
  const [tab, setTab] = useState('chat');
  const [seed, setSeed] = useState({ tab: '', q: '' });
  const [pinned, setPinned] = useState(false);   // desktop: locked open
  const [peek, setPeek] = useState(false);       // desktop: sidebar visible (hover or button)
  const [manual, setManual] = useState(false);   // desktop: opened with the top-bar button, stays until closed
  const [drawer, setDrawer] = useState(false);   // mobile: slide-in menu
  const [searchOpen, setSearchOpen] = useState(false);
  const [chatReset, setChatReset] = useState(0);
  const [projectReset, setProjectReset] = useState(0);
  const [backgroundEffect, setBackgroundEffect] = useState(null);
  const [savedChats, setSavedChats] = useState([]);
  const [savedProjects, setSavedProjects] = useState([]);
  const [openedChat, setOpenedChat] = useState(null);
  const [openedProject, setOpenedProject] = useState(null);
  const [activeChatId, setActiveChatId] = useState('');
  const [activeProjectId, setActiveProjectId] = useState('');
  const [tourActive, setTourActive] = useState(false);
  const openCounter = useRef(0);
  const timer = useRef(null);

  const refreshChats = useCallback(async () => {
    try { setSavedChats(await listSaved('chats')); } catch {}
  }, []);
  const refreshProjects = useCallback(async () => {
    try { setSavedProjects(await listSaved('projects')); } catch {}
  }, []);
  useEffect(() => { void refreshChats(); void refreshProjects(); }, [refreshChats, refreshProjects]);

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

  // Landing prompt hand-off: /app?tab=build&q=...
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const t = p.get('tab'), q = p.get('q') || '', panel = p.get('panel');
    if (t === 'build' || t === 'chat') setTab(t);
    if (q) setSeed({ tab: t === 'chat' ? 'chat' : 'build', q });
    // A release banner link can ask SYNTHCODE to open one of its panels.
    if (panel) {
      setTab('build');
      setTimeout(() => window.dispatchEvent(new CustomEvent('synth:open-panel', { detail: { panel } })), 0);
    }
    if (location.search) history.replaceState(null, '', '/app');
  }, []);

  // A banner or another surface can ask for a SYNTHCODE panel while the workspace is open.
  useEffect(() => {
    const onOpen = (event) => { if (event.detail?.panel) setTab('build'); };
    window.addEventListener('synth:open-panel', onOpen);
    return () => window.removeEventListener('synth:open-panel', onOpen);
  }, []);

  useEffect(() => { try { setPinned(localStorage.getItem(PIN_KEY) === '1'); } catch {} }, []);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen((open) => !open); return; }
      if (e.key === 'Escape') { setSearchOpen(false); setDrawer(false); setManual(false); setPeek(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Desktop hover behaviour (ignored while pinned).
  const show = () => { if (pinned) return; clearTimeout(timer.current); setPeek(true); };
  const hide = () => { if (pinned || manual) return; clearTimeout(timer.current); timer.current = setTimeout(() => setPeek(false), 160); };
  const togglePin = () => {
    const next = !pinned;
    setPinned(next);
    setManual(false);
    setPeek(!next); // unpinning with the cursor on the sidebar: stay open until the cursor leaves
    try { localStorage.setItem(PIN_KEY, next ? '1' : '0'); } catch {}
  };
  const togglePanel = () => {
    clearTimeout(timer.current);
    if (peek) { setPeek(false); setManual(false); } else { setPeek(true); setManual(true); }
  };
  const closeSidebar = () => { setDrawer(false); setManual(false); setPeek(false); };
  // The onboarding tour opens the sidebar for the steps that point at it.
  const setTourSidebar = useCallback((open) => {
    clearTimeout(timer.current);
    if (window.matchMedia('(max-width:900px)').matches) { setDrawer(open); return; }
    setPeek(open);
    setManual(open);
  }, []);
  const openBuilderMenu = () => {
    clearTimeout(timer.current);
    if (window.matchMedia('(max-width:900px)').matches || window.matchMedia('(hover:none)').matches) setDrawer(true);
    else { setPeek(true); setManual(true); }
  };
  const choose = useCallback((k) => { setTab(k); setDrawer(false); }, []);
  const title = tab === 'build' ? 'SYNTHCODE' : 'SYNTH ASSISTANT';

  // Sidebar actions. Panels live inside SYNTHCODE, so the sidebar asks it to open one.
  const newChat = () => { setTab('chat'); setActiveChatId(''); setOpenedChat(null); setChatReset((n) => n + 1); closeSidebar(); };
  const newProject = () => { setTab('build'); setActiveProjectId(''); setOpenedProject(null); setProjectReset((n) => n + 1); closeSidebar(); };
  const openChat = async (id) => {
    closeSidebar();
    try {
      const chat = await loadSaved('chats', id);
      if (!chat) return;
      openCounter.current += 1;
      setTab('chat');
      setActiveChatId(chat.id);
      setOpenedChat({ key: `${chat.id}:${openCounter.current}`, chat });
    } catch {}
  };
  const openProject = async (id) => {
    closeSidebar();
    try {
      const project = await loadSaved('projects', id);
      if (!project) return;
      openCounter.current += 1;
      setTab('build');
      setActiveProjectId(project.id);
      setOpenedProject({ key: `${project.id}:${openCounter.current}`, project });
    } catch {}
  };
  const removeChat = async (id) => {
    try {
      await deleteSaved('chats', id);
      if (activeChatId === id) { setActiveChatId(''); setOpenedChat(null); setChatReset((n) => n + 1); }
      await refreshChats();
    } catch {}
  };
  const removeProject = async (id) => {
    try {
      await deleteSaved('projects', id);
      if (activeProjectId === id) { setActiveProjectId(''); setOpenedProject(null); setProjectReset((n) => n + 1); }
      await refreshProjects();
    } catch {}
  };
  const renameChat = async (id, title) => {
    try {
      const chat = await loadSaved('chats', id);
      if (!chat) return;
      await updateSaved('chats', id, { title, messages: chat.messages });
      await refreshChats();
    } catch {}
  };
  const renameProject = async (id, title) => {
    try {
      const project = await loadSaved('projects', id);
      if (!project) return;
      await updateSaved('projects', id, { title, language: project.language, files: project.files, dirs: project.dirs, history: project.history });
      await refreshProjects();
    } catch {}
  };
  const openSettings = (section) => {
    closeSidebar();
    window.dispatchEvent(new CustomEvent('synth:open-settings', { detail: { tab: section } }));
  };
  const openPanel = (panel) => {
    closeSidebar();
    if (panel === 'github') { openSettings('integrations'); return; }
    setTab('build');
    window.dispatchEvent(new CustomEvent('synth:open-panel', { detail: { panel } }));
  };
  const runSearchAction = (id) => {
    if (id === 'new-chat') { newChat(); return; }
    if (id === 'new-project') { newProject(); return; }
    if (id === 'mode-chat') { choose('chat'); return; }
    if (id === 'mode-build') { choose('build'); return; }
    if (id === 'settings') { openSettings('personalization'); return; }
    if (id === 'notifications') { openSettings('notification'); return; }
    openPanel(id);
  };

  return (
    <div className={'app' + (pinned ? ' is-pinned' : '')}>
      {backgroundEffect === 'antigravity' && <WorkspaceBackground />}
      <NotificationManager />
      <div className="edge" onMouseEnter={show} aria-hidden="true" />
      <div className={'scrim' + (drawer ? ' show' : '')} onClick={() => setDrawer(false)} aria-hidden="true" />

      <WorkspaceSidebar
        tab={tab}
        pinned={pinned}
        peek={peek}
        drawer={drawer}
        onSelectTab={choose}
        onNewChat={newChat}
        onNewProject={newProject}
        onOpenSearch={() => { closeSidebar(); setSearchOpen(true); }}
        onOpenPanel={openPanel}
        onOpenSettings={openSettings}
        onClose={closeSidebar}
        onTogglePin={togglePin}
        onMouseEnter={show}
        onMouseLeave={hide}
        onBackgroundEffectChange={setBackgroundEffect}
        user={user}
        chats={savedChats}
        projects={savedProjects}
        activeChatId={activeChatId}
        activeProjectId={activeProjectId}
        onOpenChat={openChat}
        onOpenProject={openProject}
        onDeleteChat={removeChat}
        onDeleteProject={removeProject}
        onRenameChat={renameChat}
        onRenameProject={renameProject}
      />

      <main className="main" onMouseDown={(e) => { if (manual && !e.target.closest('.panelbtn')) closeSidebar(); }}>
        <header className={'top' + (tab === 'build' ? ' xl' : '')} hidden={tab === 'build'}>
          <button className={'iconbtn panelbtn' + (peek ? ' on' : '')} onClick={togglePanel} aria-label={peek ? 'Close sidebar' : 'Open sidebar'} title={peek ? 'Close sidebar' : 'Open sidebar'} aria-expanded={peek} aria-controls="sidebar"><Panel /></button>
          <button className="iconbtn menubtn" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer} aria-controls="sidebar"><Menu /></button>
          <img className="topmark" src="/logo-mark.png" alt="" />
          <div className="topttl"><h1 className="toptitle">{title}</h1>{tab === 'build' && <span className="topsub">Think. Build. Evolve.</span>}</div>
          <button className="iconbtn topsearch" onClick={() => setSearchOpen(true)} aria-label="Search workspace" title="Search workspace"><Search /></button>
          <button className="iconbtn topavatar" onClick={() => openSettings('account')} aria-label="Open profile information" title="Profile">
            {profileAvatar ? <img className="top-avatar-img" src={profileAvatar} alt="" /> : <span className="top-avatar-initial">{(profileName || user?.email || 'S').charAt(0).toUpperCase()}</span>}
          </button>
        </header>
        {!tourActive && <FirstRunChecklist onOpenSettings={openSettings} />}
        <MaintenanceBanner />
        {tab === 'chat' && <CapabilityBanner variant="assistant" />}
        <div className="workspace-view chat-workspace" hidden={tab !== 'chat'}><Chat seed={seed.tab === 'chat' ? seed.q : ''} resetKey={chatReset} opened={openedChat} onSaved={(id) => { setActiveChatId(id); void refreshChats(); }} /></div>
        <div className="workspace-view builder-workspace" hidden={tab !== 'build'}><Builder seed={seed.tab === 'build' ? seed.q : ''} resetKey={projectReset} opened={openedProject} onSaved={(id) => { setActiveProjectId(id); void refreshProjects(); }} onOpenMenu={openBuilderMenu} banner={<CapabilityBanner variant="builder" />} /></div>
      </main>

      <WorkspaceSearch open={searchOpen} onClose={() => setSearchOpen(false)} onRun={runSearchAction} />
      <OnboardingTour user={user} tab={tab} onSidebarChange={setTourSidebar} onActiveChange={setTourActive} onModeChange={choose} />
    </div>
  );
}
