'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DEFAULT_PERSONALIZATION, normalizePersonalization, applyPersonalization, prepareWorkspaceWallpaper } from '../lib/personalization';
import { prepareAvatar, isSafeAvatarDataUrl } from '../lib/avatar';
import { getProfile, updateProfile } from '../lib/profile-client';
import { Check, Close, Settings as SettingsIcon } from '../lib/icons';
import { freshBadges, clearBadge } from '../lib/newbadge';
import NotificationSettings from './NotificationSettings';
import EmailSettings from './EmailSettings';
import IntegrationsSettings from './IntegrationsSettings';

const STORAGE_KEY = 'synth-personalization-v1';
const MOTION_KEY = 'synth-reduce-motion';
const INTEGRATIONS_SEEN_KEY = 'synth-integrations-seen-v1';
const WORKSPACE_NEW_KEY = 'synth-workspace-tab-new-v1';
const THEME_CHOICES = [
  { id: 'midnight', title: 'Dark', note: 'SYNTH’s deep original palette', color: '#10162e', toast: 'Switching off the lights' },
  { id: 'light', title: 'Light', note: 'Bright surfaces, calm contrast', color: '#edf2fb', toast: 'Bringing in the daylight' },
  { id: 'system', title: 'System', note: 'Follow your device appearance', color: '#8896ae', toast: 'Matching your device’s appearance' },
  { id: 'aurora', title: 'Aurora', note: 'Teal glow over deep blue', color: '#22c7b8', toast: 'Letting the aurora flow' },
  { id: 'obsidian', title: 'Obsidian', note: 'Low-glare near-black surfaces', color: '#111318', toast: 'Going deeper into the dark' },
  { id: 'ember', title: 'Ember', note: 'Warm charcoal and copper', color: '#d47a53', toast: 'Warming up your workspace' },
  { id: 'forest', title: 'Forest', note: 'Deep green, soft mint glow', color: '#398d69', toast: 'Settling into the forest' },
];
const ACCENTS = [
  { id: 'cyan', title: 'Ocean cyan', color: '#22d3ee' },
  { id: 'violet', title: 'Violet', color: '#a78bfa' },
  { id: 'emerald', title: 'Emerald', color: '#34d399' },
  { id: 'amber', title: 'Amber', color: '#fbbf24' },
  { id: 'rose', title: 'Rose', color: '#fb7185' },
];
const FONTS = [
  { id: 'default', title: 'Sora + Inter', note: 'Workspace default' },
  { id: 'system', title: 'System', note: 'Native device font' },
  { id: 'serif', title: 'Serif', note: 'Traditional reading style' },
  { id: 'mono', title: 'Monospace', note: 'Code-inspired typography' },
];
const TEXT_SIZES = [
  { id: 'small', title: 'Small' },
  { id: 'standard', title: 'Default' },
  { id: 'large', title: 'Large' },
];
const CHAT_STYLES = [
  { id: 'gradient', title: 'Gradient', note: 'Colorful user messages' },
  { id: 'solid', title: 'Soft', note: 'Quiet solid bubbles' },
  { id: 'minimal', title: 'Minimal', note: 'Assistant answers without a card' },
];
const DENSITIES = [
  { id: 'comfortable', title: 'Comfortable' },
  { id: 'compact', title: 'Compact' },
];
const BACKGROUND_EFFECTS = [
  { id: 'antigravity', title: 'Antigravity', note: 'Animated particles', color: '#8057ff' },
  { id: 'static', title: 'Original', note: 'Static gradient', color: '#73819f' },
];
const TABS = [
  { id: 'personalization', label: 'Personalization' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'notification', label: 'Notification' },
  { id: 'integrations', label: 'Integrations' },
  { id: 'account', label: 'Account' },
];
const INTEGRATION_NOTICES = new Set(['connected', 'installed', 'cancelled', 'expired', 'unavailable', 'invalid']);

function OptionGroup({ label, value, choices, onChange, className = '' }) {
  return (
    <div className={'pref-group ' + className} role="group" aria-label={label}>
      {choices.map((choice) => (
        <button key={choice.id} type="button" className={'pref-choice' + (value === choice.id ? ' selected' : '')}
          onClick={() => onChange(choice.id)} aria-pressed={value === choice.id}>
          {choice.color && <i className="pref-swatch" style={{ '--swatch': choice.color }} aria-hidden="true" />}
          <span className="pref-choice-copy"><b>{choice.title}</b>{choice.note && <small>{choice.note}</small>}</span>
          {value === choice.id && <span className="pref-check" aria-hidden="true"><Check width="15" height="15" /></span>}
        </button>
      ))}
    </div>
  );
}

export default function Personalization({ onBackgroundEffectChange, pinned = false, onTogglePinned }) {
  const [open, setOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState('personalization');
  const [integrationsNew, setIntegrationsNew] = useState(false);
  const [workspaceNew, setWorkspaceNew] = useState(false);
  const [integrationNotice, setIntegrationNotice] = useState('');
  const [prefs, setPrefs] = useState(DEFAULT_PERSONALIZATION);
  const trigger = useRef(null);
  const dialog = useRef(null);
  const tabButtons = useRef({});
  const wallpaperInput = useRef(null);
  const toastTimers = useRef([]);
  const [themeToast, setThemeToast] = useState(null);
  const [wallpaperBusy, setWallpaperBusy] = useState(false);
  const [wallpaperError, setWallpaperError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState('');
  const [deleteDelay, setDeleteDelay] = useState(3);
  const [profile, setProfile] = useState(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSaved, setProfileSaved] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarPreview, setAvatarPreview] = useState('');
  const avatarInput = useRef(null);

  useEffect(() => {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch {}
    const next = normalizePersonalization(saved);
    setPrefs(next);
    applyPersonalization(next);
    onBackgroundEffectChange?.(next.backgroundEffect);
    try { setIntegrationsNew(localStorage.getItem(INTEGRATIONS_SEEN_KEY) !== '1'); } catch { setIntegrationsNew(true); }
    setWorkspaceNew(freshBadges(WORKSPACE_NEW_KEY, ['workspace']).length > 0);
    setReady(true);
  }, []);

  // The sidebar and the search palette can open a specific settings section.
  useEffect(() => {
    const onOpen = (event) => {
      const tab = event.detail?.tab;
      if (TABS.some((item) => item.id === tab)) setActiveTab(tab);
      setOpen(true);
    };
    window.addEventListener('synth:open-settings', onOpen);
    return () => window.removeEventListener('synth:open-settings', onOpen);
  }, []);

  useEffect(() => {
    let saved = false;
    try { saved = localStorage.getItem(MOTION_KEY) === '1'; } catch {}
    setReduceMotion(saved);
    document.documentElement.dataset.motion = saved ? 'reduced' : 'full';
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    const notice = url.searchParams.get('integration') || '';
    if (!INTEGRATION_NOTICES.has(notice)) return;
    setIntegrationNotice(notice);
    setActiveTab('integrations');
    setOpen(true);
    markIntegrationsSeen();
    url.searchParams.delete('integration');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, []);

  useEffect(() => {
    if (!ready) return;
    applyPersonalization(prefs);
    onBackgroundEffectChange?.(prefs.backgroundEffect);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch {}
  }, [prefs, ready, onBackgroundEffectChange]);

  useEffect(() => () => toastTimers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (!deleteOpen) { setDeleteDelay(3); return; }
    setDeleteDelay(3);
    const timer = setInterval(() => {
      setDeleteDelay((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [deleteOpen]);

  useEffect(() => {
    if (!open || activeTab !== 'account' || profile) return undefined;
    let active = true;
    (async () => {
      try {
        const data = await getProfile();
        if (!active || !data) return;
        setProfile(data);
        setDisplayName(data.display_name || '');
        setAvatarUrl(data.avatar_url || '');
        setAvatarPreview(data.avatar_url || '');
      } catch (error) {
        if (active) setProfileError(error instanceof Error ? error.message : 'Your profile could not be loaded.');
      }
    })();
    return () => { active = false; };
  }, [open, activeTab, profile]);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const frame = requestAnimationFrame(() => tabButtons.current[activeTab]?.focus());
    const onKeyDown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); return; }
      if (event.key !== 'Tab') return;
      const nodes = [...(dialog.current?.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])') || [])];
      if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [open, activeTab]);

  function update(key, value) {
    setPrefs((current) => ({ ...current, [key]: value }));
  }

  function selectTheme(theme) {
    update('theme', theme);
    const choice = THEME_CHOICES.find((item) => item.id === theme);
    if (!choice) return;
    toastTimers.current.forEach(clearTimeout);
    setThemeToast({ message: choice.toast, leaving: false, id: Date.now() });
    toastTimers.current = [
      setTimeout(() => setThemeToast((current) => current ? { ...current, leaving: true } : current), 1650),
      setTimeout(() => setThemeToast(null), 1980),
    ];
  }

  async function chooseWallpaper(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setWallpaperBusy(true);
    setWallpaperError('');
    try {
      const wallpaper = await prepareWorkspaceWallpaper(file);
      update('wallpaper', wallpaper);
    } catch (error) {
      setWallpaperError(error instanceof Error ? error.message : 'That image could not be prepared. Try another PNG, JPEG or WebP image.');
    } finally {
      setWallpaperBusy(false);
      input.value = '';
    }
  }

  function reset() {
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    setPrefs({ ...DEFAULT_PERSONALIZATION });
  }

  function toggleReduceMotion() {
    setReduceMotion((current) => {
      const next = !current;
      try { localStorage.setItem(MOTION_KEY, next ? '1' : '0'); } catch {}
      document.documentElement.dataset.motion = next ? 'reduced' : 'full';
      return next;
    });
  }

  function openSettings() {
    setActiveTab('personalization');
    setOpen(true);
  }

  // The tour listens for this event and starts the chosen product tour from step one.
  function replayTour(tour) {
    setOpen(false);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('synth:start-tour', { detail: { tour } })), 80);
  }

  // A card in the Integrations tab closes Settings and opens the panel that owns that service.
  function openIntegrationPanel(panel) {
    if (!panel) return;
    setOpen(false);
    window.dispatchEvent(new CustomEvent('synth:open-panel', { detail: { panel } }));
  }

  function onTabKeyDown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const index = TABS.findIndex((tab) => tab.id === activeTab);
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1
      : (index + (event.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    const next = TABS[nextIndex].id;
    setActiveTab(next);
    if (next === 'integrations') markIntegrationsSeen();
    requestAnimationFrame(() => tabButtons.current[next]?.focus());
  }

  async function exportAccount() {
    setExportBusy(true);
    setExportError('');
    try {
      const response = await fetch('/api/account/export', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Export failed.');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'synth-account-export.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Your account data could not be exported.');
    } finally {
      setExportBusy(false);
    }
  }

  async function deleteAccount() {
    if (deleteConfirm.trim().toUpperCase() !== 'DELETE') { setDeleteError('Type DELETE to confirm.'); return; }
    if (deleteDelay > 0) { setDeleteError('Please wait a moment before deleting.'); return; }
    setDeleteBusy(true);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    setDeleteError('');
    try {
      const response = await fetch('/api/account', { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setDeleteError(data.error || 'Your account could not be deleted. Try again.'); setDeleteBusy(false); return; }
      window.location.href = '/login?logged_out=1';
    } catch {
      setDeleteError('Your account could not be deleted. Try again.');
      setDeleteBusy(false);
    }
  }

  async function saveProfile(patch) {
    setProfileBusy(true);
    setProfileError('');
    setProfileSaved('');
    try {
      const updated = await updateProfile(patch);
      if (updated) {
        setProfile(updated);
        setDisplayName(updated.display_name || '');
        setAvatarUrl(updated.avatar_url || '');
        setAvatarPreview(updated.avatar_url || '');
      }
      setProfileSaved('Saved.');
      window.dispatchEvent(new CustomEvent('synth:profile-updated', { detail: {
        avatarUrl: (updated && updated.avatar_url) || (patch.avatarUrl !== undefined ? patch.avatarUrl : avatarUrl),
        displayName: (updated && updated.display_name) || (patch.displayName !== undefined ? patch.displayName : displayName),
      } }));
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Your profile could not be saved.');
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleAvatarFile(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setProfileBusy(true);
    setProfileError('');
    try {
      const dataUrl = await prepareAvatar(file);
      setAvatarPreview(dataUrl);
      await saveProfile({ avatarUrl: dataUrl });
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'That image could not be prepared.');
      setAvatarPreview(avatarUrl);
    } finally {
      setProfileBusy(false);
      input.value = '';
    }
  }

  function markIntegrationsSeen() {
    setIntegrationsNew(false);
    try { localStorage.setItem(INTEGRATIONS_SEEN_KEY, '1'); } catch {}
  }

  return (
    <>
      <button ref={trigger} type="button" className="navbtn settings-launch sb-row" onClick={openSettings} aria-haspopup="dialog" aria-expanded={open}>
        <span className="sb-ico"><SettingsIcon /></span><span className="sb-label">Settings</span>
      </button>
      {open && ready && createPortal(
        <div className="settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <section className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title" ref={dialog}>
            <header className="settings-head">
              <div><span className="settings-kicker">SYNTH WORKSPACE</span><h2 id="settings-title">Settings</h2><p>Personalize your workspace, notifications and connected services.</p></div>
              <button type="button" className="iconbtn sm settings-close" onClick={() => setOpen(false)} aria-label="Close settings"><Close /></button>
            </header>
            <div className="settings-tabs" role="tablist" aria-label="Settings sections" onKeyDown={onTabKeyDown}>
              {TABS.map((tab) => (
                <button key={tab.id} ref={(node) => { tabButtons.current[tab.id] = node; }} type="button" role="tab"
                  id={`settings-tab-${tab.id}`} aria-selected={activeTab === tab.id} aria-controls={`settings-panel-${tab.id}`}
                  tabIndex={activeTab === tab.id ? 0 : -1} className={'settings-tab' + (activeTab === tab.id ? ' active' : '')}
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id === 'integrations') markIntegrationsSeen();
                    if (tab.id === 'workspace' && workspaceNew) { clearBadge(WORKSPACE_NEW_KEY, 'workspace'); setWorkspaceNew(false); }
                  }}>
                  {tab.label}{tab.id === 'integrations' && integrationsNew && <span className="settings-new-badge">New</span>}
                  {tab.id === 'workspace' && workspaceNew && <span className="settings-new-badge">New</span>}
                </button>
              ))}
            </div>
            <div className="settings-content">
              <div id="settings-panel-personalization" role="tabpanel" aria-labelledby="settings-tab-personalization" tabIndex={0} hidden={activeTab !== 'personalization'}>
                  <section className="pref-section">
                    <div className="pref-heading"><div><h3>Platform theme</h3><p>Choose a palette for SYNTH ASSISTANT and SYNTHCODE.</p></div></div>
                    <OptionGroup label="Platform theme" value={prefs.theme} choices={THEME_CHOICES} onChange={selectTheme} className="theme-options" />
                  </section>
                  <section className="pref-section">
                    <div className="pref-heading"><div><h3>Workspace background</h3><p>Choose an effect and, optionally, keep a favorite image behind the workspace panels.</p></div></div>
                    <OptionGroup label="Workspace background effect" value={prefs.backgroundEffect} choices={BACKGROUND_EFFECTS} onChange={(value) => update('backgroundEffect', value)} className="theme-options settings-background-options" />
                    <div className="settings-wallpaper-layout">
                      <div className={'settings-wallpaper-preview' + (prefs.wallpaper ? ' has-image' : '')} role="img" aria-label={prefs.wallpaper ? 'Selected workspace background preview' : 'No custom background selected'}>
                        {prefs.wallpaper ? <img src={prefs.wallpaper} alt="" /> : <span>Your background preview</span>}
                        {prefs.wallpaper && <i className="settings-wallpaper-wash" style={{ opacity: prefs.wallpaperDim / 100 }} aria-hidden="true" />}
                      </div>
                      <div className="settings-wallpaper-actions">
                        <input ref={wallpaperInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseWallpaper} hidden aria-label="Choose a workspace background image" />
                        <div className="settings-wallpaper-buttons">
                          <button type="button" className="settings-wallpaper-button" onClick={() => wallpaperInput.current?.click()} disabled={wallpaperBusy}>
                            {wallpaperBusy ? 'Preparing image…' : prefs.wallpaper ? 'Change image' : 'Choose image'}
                          </button>
                          {prefs.wallpaper && <button type="button" className="settings-wallpaper-remove" onClick={() => { update('wallpaper', ''); setWallpaperError(''); }} disabled={wallpaperBusy}>Remove</button>}
                        </div>
                        <p>PNG, JPEG or WebP · resized on this device · never uploaded.</p>
                      </div>
                    </div>
                    {prefs.wallpaper && <div className="settings-wallpaper-dim">
                      <label htmlFor="settings-wallpaper-dim"><span>Readability overlay</span><b>{prefs.wallpaperDim}%</b></label>
                      <input id="settings-wallpaper-dim" type="range" min="0" max="80" step="5" value={prefs.wallpaperDim} onChange={(event) => update('wallpaperDim', Number(event.target.value))} />
                      <small>Increase the wash to keep text and glass panels easy to read.</small>
                    </div>}
                    {wallpaperError && <p className="settings-wallpaper-error" role="alert">{wallpaperError}</p>}
                  </section>
                  <section className="pref-section">
                    <div className="pref-heading"><div><h3>Accent color</h3><p>Updates highlights, buttons, focus rings and progress bars.</p></div></div>
                    <OptionGroup label="Accent color" value={prefs.accent} choices={ACCENTS} onChange={(value) => update('accent', value)} className="accent-options" />
                  </section>
                  <section className="pref-section">
                    <div className="pref-heading"><div><h3>Typography</h3><p>Current workspace default: Sora headings with Inter body text.</p></div></div>
                    <OptionGroup label="Workspace font" value={prefs.font} choices={FONTS} onChange={(value) => update('font', value)} className="font-options" />
                    <div className="pref-subheading"><b>Text size</b><span>Adjust reading size across the workspace.</span></div>
                    <OptionGroup label="Text size" value={prefs.textSize} choices={TEXT_SIZES} onChange={(value) => update('textSize', value)} className="seg-options" />
                  </section>
                  <section className="pref-section">
                    <div className="pref-heading"><div><h3>Conversation appearance</h3><p>Change how messages are presented in SYNTH Assistant.</p></div></div>
                    <OptionGroup label="Chat bubble style" value={prefs.chatStyle} choices={CHAT_STYLES} onChange={(value) => update('chatStyle', value)} className="theme-options" />
                    <div className="pref-subheading"><b>Message spacing</b><span>Choose the amount of space between turns.</span></div>
                    <OptionGroup label="Message spacing" value={prefs.density} choices={DENSITIES} onChange={(value) => update('density', value)} className="seg-options" />
                  </section>
              </div>
              <div id="settings-panel-workspace" role="tabpanel" aria-labelledby="settings-tab-workspace" tabIndex={0} hidden={activeTab !== 'workspace'}>
                <section className="pref-section">
                  <div className="pref-heading"><div><h3>Sidebar</h3><p>Choose how the workspace sidebar behaves on wide screens.</p></div></div>
                  <button type="button" className={'settings-switch' + (pinned ? ' on' : '')} role="switch" aria-checked={pinned} onClick={onTogglePinned}>
                    <span className="settings-switch-track" aria-hidden="true"><i /></span>
                    <span className="settings-switch-copy"><b>Keep the sidebar pinned</b><small>{pinned ? 'The sidebar stays open until you unpin it.' : 'The sidebar opens on hover and closes when you move away.'}</small></span>
                  </button>
                </section>
                <section className="pref-section">
                  <div className="pref-heading"><div><h3>Motion</h3><p>Reduce animation across the workspace.</p></div></div>
                  <button type="button" className={'settings-switch' + (reduceMotion ? ' on' : '')} role="switch" aria-checked={reduceMotion} onClick={toggleReduceMotion}>
                    <span className="settings-switch-track" aria-hidden="true"><i /></span>
                    <span className="settings-switch-copy"><b>Reduce motion</b><small>{reduceMotion ? 'Animations are off.' : 'Sidebar, dialogs and icons animate.'}</small></span>
                  </button>
                </section>
                <section className="pref-section">
                  <div className="pref-heading"><div><h3>Guided tours</h3><p>Walk through SYNTH Assistant or SYNTHCODE again, step by step.</p></div></div>
                  <div className="onboarding-replay-group">
                    <button type="button" className="settings-wallpaper-button onboarding-replay" onClick={() => replayTour('assistant')}>Replay Assistant tour</button>
                    <button type="button" className="settings-wallpaper-button onboarding-replay" onClick={() => replayTour('code')}>Replay SYNTHCODE tour</button>
                  </div>
                </section>
              </div>
              <div id="settings-panel-notification" role="tabpanel" aria-labelledby="settings-tab-notification" tabIndex={0} hidden={activeTab !== 'notification'}>
                <EmailSettings />
                <NotificationSettings />
              </div>
              <div id="settings-panel-integrations" role="tabpanel" aria-labelledby="settings-tab-integrations" tabIndex={0} hidden={activeTab !== 'integrations'}>
                <IntegrationsSettings notice={integrationNotice} onOpenPanel={openIntegrationPanel} />
              </div>
              <div id="settings-panel-account" role="tabpanel" aria-labelledby="settings-tab-account" tabIndex={0} hidden={activeTab !== 'account'}>
                <section className="pref-section">
                  <div className="pref-heading"><div><h3>Profile</h3><p>Your name and picture. The picture is resized to fit every screen.</p></div></div>
                  <div className="profile-card">
                    <div className="profile-avatar-preview" aria-label="Profile picture preview">
                      {avatarPreview ? <img src={avatarPreview} alt="" /> : <span>{(displayName || profile?.email || 'S').charAt(0).toUpperCase()}</span>}
                    </div>
                    <div className="profile-fields">
                      <label className="profile-field"><span>Display name</span>
                        <input type="text" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Your name" maxLength={80} />
                      </label>
                      <label className="profile-field"><span>Email</span>
                        <input type="email" value={profile?.email || ''} readOnly />
                      </label>
                      <div className="profile-actions">
                        <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarFile} hidden aria-label="Choose a profile picture" />
                        <button type="button" className="settings-wallpaper-button" onClick={() => avatarInput.current?.click()} disabled={profileBusy}>
                          {profileBusy ? 'Preparing…' : avatarPreview ? 'Change picture' : 'Choose picture'}
                        </button>
                        {avatarPreview && <button type="button" className="settings-wallpaper-remove" onClick={() => { setAvatarPreview(''); void saveProfile({ avatarUrl: '' }); }} disabled={profileBusy}>Remove</button>}
                        <button type="button" className="primary" onClick={() => void saveProfile({ displayName, avatarUrl: avatarPreview })} disabled={profileBusy}>
                          {profileBusy ? 'Saving…' : 'Save profile'}
                        </button>
                      </div>
                      {profileError && <p className="settings-wallpaper-error" role="alert">{profileError}</p>}
                      {profileSaved && !profileError && <p className="muted">{profileSaved}</p>}
                    </div>
                  </div>
                </section>
                <section className="pref-section danger-zone">
                  <div className="pref-heading"><div><h3>Danger zone</h3><p>These actions are permanent and cannot be undone.</p></div></div>
                  <div className="danger-zone-card">
                    <div>
                      <b>Delete account</b>
                      <p>Permanently delete your account and all saved chats and projects. This cannot be undone.</p>
                    </div>
                    <button type="button" className="danger-btn" onClick={() => setDeleteOpen(true)}>Delete account</button>
                    <div className="danger-export">
                      <button type="button" className="settings-wallpaper-button" onClick={() => void exportAccount()} disabled={exportBusy}>
                        {exportBusy ? 'Exporting…' : 'Export account data'}
                      </button>
                      {exportError && <p className="settings-wallpaper-error" role="alert">{exportError}</p>}
                    </div>
                  </div>
                </section>
              </div>
            </div>
            <footer className="settings-foot">
              <span>{activeTab === 'personalization' ? 'Appearance saved automatically on this device.' : activeTab === 'workspace' ? 'Workspace layout saved on this device.' : activeTab === 'notification' ? 'Notification choices saved on this device.' : 'Each service connects only with your approval.'}</span>
              <div>{activeTab === 'personalization' && <button type="button" className="settings-reset" onClick={reset}>Reset defaults</button>}<button type="button" className="primary settings-done" onClick={() => setOpen(false)}>Done</button></div>
            </footer>
          </section>
        </div>,
        document.body,
      )}
      {deleteOpen && createPortal(
        <div className="settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteOpen(false); }}>
          <section className="settings-dialog danger-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
            <header className="settings-head">
              <div><span className="settings-kicker">DANGER ZONE</span><h2 id="delete-account-title">Delete account</h2><p>This is permanent. Your account and all saved chats and projects will be deleted.</p></div>
              <button type="button" className="iconbtn sm settings-close" onClick={() => setDeleteOpen(false)} aria-label="Close"><Close /></button>
            </header>
            <div className="settings-content">
              <section className="pref-section">
                <p>Type DELETE to confirm account deletion.</p>
                <input type="text" value={deleteConfirm} onChange={(event) => setDeleteConfirm(event.target.value)} placeholder="DELETE" aria-label="Confirm deletion" />
                {deleteError && <p className="settings-wallpaper-error" role="alert">{deleteError}</p>}
              </section>
            </div>
            <footer className="settings-foot">
              <span>This cannot be undone.</span>
              <div>
                <button type="button" className="settings-reset" onClick={() => setDeleteOpen(false)} disabled={deleteBusy}>Cancel</button>
                <button type="button" className="danger-btn" onClick={deleteAccount} disabled={deleteBusy || deleteDelay > 0 || deleteConfirm.trim().toUpperCase() !== 'DELETE'}>{deleteBusy ? 'Deleting…' : deleteDelay > 0 ? `Wait ${deleteDelay}s` : 'Delete account'}</button>
              </div>
            </footer>
          </section>
        </div>,
        document.body,
      )}
      {themeToast && createPortal(
        <div key={themeToast.id} className={'theme-transition-toast' + (themeToast.leaving ? ' leaving' : '')} role="status" aria-live="polite" aria-atomic="true">
          <span className="theme-transition-mark" aria-hidden="true" />
          <span>{themeToast.message}</span>
        </div>,
        document.body,
      )}
    </>
  );
}
