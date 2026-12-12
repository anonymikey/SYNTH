'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Close, Arrow, Build, Flask, Globe, Settings, Plug, Lock, Activity,
  Palette, Check, Layers, BookOpen, Search, Monitor, Pause, Refresh, Sparkles,
} from '../lib/icons';
import {
  BANNER_STORAGE_KEY, latestPublishedRelease, releaseBanner, bannerActions,
  dismissedReleases, withDismissed,
} from '../lib/release-banner';

const SYNC_EVENT = 'synth-capabilities-banner-dismissed';

const ICONS = {
  Build, Flask, Globe, Settings, Plug, Lock, Activity,
  Palette, Check, Layers, BookOpen, Search, Monitor, Pause, Refresh, Sparkles,
};

const ART = {
  landing: '/synth-banner-landing.webp',
  assistant: '/synth-banner-assistant.webp',
  builder: '/synth-banner-builder.webp',
  updates: '/synth-banner-updates.webp',
};

export default function CapabilityBanner({ variant = 'landing' }) {
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState([]);
  const content = releaseBanner(latestPublishedRelease());
  const actions = bannerActions(content, variant);
  const stored = dismissed.includes(content?.slug);

  useEffect(() => {
    const readDismissal = () => {
      try { setDismissed(dismissedReleases(localStorage.getItem(BANNER_STORAGE_KEY))); }
      catch { setDismissed([]); }
      setReady(true);
    };
    const onStorage = (event) => {
      if (event.key === BANNER_STORAGE_KEY || event.type === SYNC_EVENT) readDismissal();
    };
    readDismissal();
    window.addEventListener('storage', onStorage);
    window.addEventListener(SYNC_EVENT, onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(SYNC_EVENT, onStorage);
    };
  }, []);

  // Inside the workspace, open the panel in place instead of navigating to the same route.
  function follow(event, action) {
    acknowledge();
    if (!action.panel || window.location.pathname !== '/app') return;
    event.preventDefault();
    window.dispatchEvent(new CustomEvent('synth:open-panel', { detail: { panel: action.panel } }));
  }

  function acknowledge() {
    if (!content) return;
    setDismissed((list) => (list.includes(content.slug) ? list : [...list, content.slug]));
    try {
      localStorage.setItem(BANNER_STORAGE_KEY, withDismissed(localStorage.getItem(BANNER_STORAGE_KEY), content.slug));
    } catch {}
    window.dispatchEvent(new Event(SYNC_EVENT));
  }

  if (!ready || !content || stored) return null;

  return (
    <aside className={`capbanner capbanner-${variant}`} aria-label="Latest SYNTH release announcement">
      <img className="capbanner-art" src={ART[variant] || ART.landing} alt="" aria-hidden="true" />
      <div className="capbanner-glow" aria-hidden="true" />
      <div className="capbanner-copy">
        <p className="capbanner-eyebrow"><i />{content.eyebrow}</p>
        <h2>{content.title}</h2>
        <p className="capbanner-description">{content.description}</p>
        <div className="capbanner-features" aria-label="Release highlights">
          {content.features.map(({ icon, text }) => {
            const Icon = ICONS[icon] || Layers;
            return <span className="capbanner-feature" key={text}><Icon width="15" height="15" /><span>{text}</span></span>;
          })}
        </div>
        <div className="capbanner-actions">
          {actions.map((action) => (
            <Link key={action.href} href={action.href} onClick={(event) => follow(event, action)} className={'capbanner-link' + (action.primary ? ' primary' : '')}>
              {action.label}{action.primary && <Arrow width="16" height="16" />}
            </Link>
          ))}
        </div>
        {content.note && <p className="capbanner-note">{content.note}</p>}
      </div>
      <button type="button" className="capbanner-dismiss" onClick={acknowledge} aria-label="Dismiss this release note; it will not return on this browser" title="Dismiss — it won’t return on this browser"><Close width="18" height="18" /></button>
    </aside>
  );
}
