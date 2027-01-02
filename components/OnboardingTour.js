'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, Check, Download, Img, Layers, MessagePlus, Palette, Play, Search, Settings, Sparkles, Terminal,
} from '../lib/icons';

const STORAGE_KEY = 'synth-onboarding-v1';
const FIRST_RUN_KEY = 'synth-first-run-seen';
const TOUR_EVENT = 'synth:start-tour';

// Each product has its own tour. The workspace mode picks which one runs.
const TOURS = {
  assistant: {
    mode: 'chat',
    label: 'SYNTH Assistant',
    steps: [
      {
        id: 'welcome',
        kind: 'intro',
        eyebrow: 'SYNTH Assistant',
        title: 'Meet SYNTH Assistant',
        body: 'Ask questions, write text, make images and get answers. Here is a quick tour of your workspace.',
        features: [
          { Icon: Sparkles, label: 'Ask anything', note: 'Answers and ideas' },
          { Icon: Img, label: 'Make images', note: 'Type /image' },
          { Icon: MessagePlus, label: 'Keep your chats', note: 'Saved automatically' },
        ],
      },
      {
        id: 'sidebar',
        target: '.side .sb-actions',
        placement: 'right',
        sidebar: true,
        eyebrow: 'Your workspace',
        title: 'Start something new',
        body: 'Use New chat for a fresh SYNTH Assistant conversation, New project for SYNTHCODE, and Search to jump to anything.',
        icon: MessagePlus,
      },
      {
        id: 'modes',
        target: '.side .sb-modes',
        placement: 'right',
        sidebar: true,
        eyebrow: 'Two tools, one place',
        title: 'Switch between Assistant and SYNTHCODE',
        body: 'SYNTH Assistant answers questions and makes images. SYNTHCODE builds, runs and previews projects in your browser. The first time you switch to SYNTHCODE, its own tour starts.',
        icon: Terminal,
      },
      {
        id: 'settings',
        target: '.side .settings-launch',
        placement: 'right',
        sidebar: true,
        eyebrow: 'Personalize',
        title: 'Make the workspace yours',
        body: 'Open Settings to pick a theme, accent color, wallpaper and text size. You can also manage notifications, connected services and your account there.',
        icon: Settings,
      },
      {
        id: 'composer',
        target: '.main .compose',
        placement: 'below',
        sidebar: false,
        eyebrow: 'SYNTH Assistant',
        title: 'Just ask',
        body: 'Type a question or describe an image. Use /image to create a picture, and use the toolbar to attach a file or record your voice.',
        icon: Sparkles,
      },
      {
        id: 'search',
        target: '.top .topsearch',
        placement: 'left',
        sidebar: false,
        eyebrow: 'Shortcuts',
        title: 'Find anything in a second',
        body: 'Open Search from here, or press Ctrl K (⌘K on a Mac). Search finds chats, projects, tools and settings.',
        icon: Search,
      },
      {
        id: 'done',
        kind: 'outro',
        eyebrow: 'All set',
        title: 'You are ready to explore',
        body: 'Your getting started checklist is ready in the workspace. Switch to SYNTHCODE any time to start its tour. You can replay both tours from Settings, then Workspace.',
        icon: Check,
      },
    ],
  },
  code: {
    mode: 'build',
    label: 'SYNTHCODE',
    steps: [
      {
        id: 'code-welcome',
        kind: 'intro',
        eyebrow: 'SYNTHCODE',
        title: 'Meet SYNTHCODE',
        body: 'Describe an app, page or tool. SYNTHCODE writes the code, runs it in your browser and shows a live preview. Here is a quick tour.',
        features: [
          { Icon: Terminal, label: 'Describe or pick a template', note: 'Start fast' },
          { Icon: Play, label: 'Live preview', note: 'Right in the browser' },
          { Icon: Download, label: 'Export or share', note: 'Your code' },
        ],
      },
      {
        id: 'code-topbar',
        target: '.builder-workspace .builder-topbar',
        placement: 'below',
        sidebar: false,
        eyebrow: 'Build studio',
        title: 'Your project at a glance',
        body: 'See the project name and build status at the top. Open the workspace menu to switch modes or find saved projects.',
        icon: Terminal,
      },
      {
        id: 'code-tools',
        target: '.side nav[aria-label="SYNTHCODE tools"]',
        placement: 'right',
        sidebar: true,
        eyebrow: 'SYNTHCODE tools',
        title: 'Shape how SYNTHCODE builds',
        body: 'Design systems, Skills, Connections, Plugins and GitHub live in the sidebar. Open one to change how SYNTHCODE works for you.',
        icon: Layers,
      },
      {
        id: 'code-composer',
        target: '.builder-workspace .compose',
        placement: 'below',
        sidebar: false,
        eyebrow: 'Describe it',
        title: 'Tell SYNTHCODE what to build',
        body: 'Type a clear idea, paste a screenshot or attach a file. Use the language button to set the output, then press Build or Enter.',
        icon: Sparkles,
      },
      {
        id: 'code-templates',
        target: '.builder-workspace .bw-templates-heading',
        placement: 'above',
        sidebar: false,
        eyebrow: 'Quick start',
        title: 'Start with a template',
        body: 'Pick a ready-made template, or use one of the idea chips above. You can change everything after it builds.',
        icon: Palette,
      },
      {
        id: 'code-done',
        kind: 'outro',
        eyebrow: 'All set',
        title: 'Start building',
        body: 'After the first build, use the Preview and Code tabs to check your project. You can replay both tours from Settings, then Workspace.',
        icon: Check,
      },
    ],
  },
};

function storageKeyFor(user) {
  return String(user?.id || user?.email || 'guest');
}

function readSeen() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

function isSeen(key, tourId) {
  try {
    const saved = readSeen();
    if (saved[`${key}:${tourId}`]) return true;
    // Older saved state had one flag for the whole workspace.
    if (tourId === 'assistant' && saved[key]) return true;
    // Accounts that already used the workspace keep their old state. Once either
    // tour starts, the other tour still starts on its first visit.
    const hasTourState = Object.keys(saved).some((item) => item === key || item.startsWith(`${key}:`));
    if (!hasTourState && localStorage.getItem(FIRST_RUN_KEY) === '1') return true;
  } catch {}
  return false;
}

function markSeen(key, tourId) {
  try {
    const saved = readSeen();
    saved[`${key}:${tourId}`] = 1;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {}
}

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.max(min, Math.min(max, value));
}

function sameRect(a, b) {
  if (!a || !b) return a === b;
  return Math.abs(a.top - b.top) < 0.75 && Math.abs(a.left - b.left) < 0.75
    && Math.abs(a.width - b.width) < 0.75 && Math.abs(a.height - b.height) < 0.75;
}

function placeCard(rect, card, vw, vh, preference) {
  const m = 14;
  const gap = 18;
  if (vw <= 640) {
    if (!rect) return { mode: 'sheet', sheetTop: false };
    // Use a bottom or top sheet on the side with room for the whole card.
    const topRoom = rect.top - 22;
    const bottomRoom = vh - (rect.top + rect.height) - 22;
    const sheetTop = topRoom >= bottomRoom;
    const room = Math.max(topRoom, bottomRoom);
    if (room < 140) return { mode: 'center' };
    // Cap the card at the free space so it never covers the highlighted element.
    return { mode: 'sheet', sheetTop, maxHeight: Math.floor(room) };
  }
  if (!rect) return { mode: 'center' };
  const spaceRight = vw - (rect.left + rect.width) - gap - m;
  const spaceLeft = rect.left - gap - m;
  const spaceBelow = vh - (rect.top + rect.height) - gap - m;
  const spaceAbove = rect.top - gap - m;
  const can = {
    right: spaceRight >= card.w,
    left: spaceLeft >= card.w,
    below: spaceBelow >= card.h,
    above: spaceAbove >= card.h,
  };
  const order = preference === 'left' ? ['left', 'below', 'above', 'right']
    : preference === 'below' ? ['below', 'above', 'right', 'left']
      : preference === 'above' ? ['above', 'below', 'right', 'left']
        : ['right', 'below', 'above', 'left'];
  const side = order.find((item) => can[item]);
  if (!side) return { mode: 'center' };
  let left;
  let top;
  if (side === 'right') {
    left = rect.left + rect.width + gap;
    top = clamp(rect.top - 10, m, vh - card.h - m);
  } else if (side === 'left') {
    left = rect.left - card.w - gap;
    top = clamp(rect.top - 10, m, vh - card.h - m);
  } else if (side === 'below') {
    left = clamp(rect.left + rect.width / 2 - card.w / 2, m, vw - card.w - m);
    top = rect.top + rect.height + gap;
  } else {
    left = clamp(rect.left + rect.width / 2 - card.w / 2, m, vw - card.w - m);
    top = rect.top - card.h - gap;
  }
  return { mode: 'floating', left: Math.round(left), top: Math.round(top) };
}

export default function OnboardingTour({ user, tab, onSidebarChange, onActiveChange, onModeChange }) {
  const [open, setOpen] = useState(false);
  const [tourId, setTourId] = useState('assistant');
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [cardSize, setCardSize] = useState(null);
  const [viewport, setViewport] = useState(null);
  const cardRef = useRef(null);
  const restoreRef = useRef(null);
  const seenKey = storageKeyFor(user);
  const activeTourId = tab === 'build' ? 'code' : 'assistant';
  const steps = TOURS[tourId].steps;
  const step = steps[Math.min(index, steps.length - 1)];

  const start = useCallback((id) => {
    const nextId = Object.prototype.hasOwnProperty.call(TOURS, id) ? id : 'assistant';
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    setTourId(nextId);
    setIndex(0);
    setRect(null);
    setOpen(true);
    onModeChange?.(TOURS[nextId].mode);
  }, [onModeChange]);

  // Show each product tour once per account on the first visit to its mode, or on replay.
  useEffect(() => {
    let timer = null;
    const onReplay = (event) => {
      clearTimeout(timer);
      start(event?.detail?.tour === 'code' ? 'code' : 'assistant');
    };
    window.addEventListener(TOUR_EVENT, onReplay);
    if (!open && !isSeen(seenKey, activeTourId)) timer = setTimeout(() => start(activeTourId), 520);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(TOUR_EVENT, onReplay);
    };
  }, [seenKey, activeTourId, open, start]);

  const finish = useCallback(() => {
    markSeen(seenKey, tourId);
    setOpen(false);
    onSidebarChange?.(false);
  }, [seenKey, tourId, onSidebarChange]);

  useEffect(() => {
    onActiveChange?.(open);
  }, [open, onActiveChange]);

  useEffect(() => {
    if (!open) return undefined;
    onSidebarChange?.(Boolean(step.sidebar));
    return undefined;
  }, [open, tourId, index, step.sidebar, onSidebarChange]);

  // Track the viewport size for card placement.
  useEffect(() => {
    if (!open) return undefined;
    const update = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [open]);

  // Follow the highlighted element while the sidebar or layout moves.
  useEffect(() => {
    if (!open) return undefined;
    let raf = 0;
    const selector = step.target;
    if (!selector) {
      setRect(null);
      return undefined;
    }
    let scrollTried = false;
    const measure = () => {
      const element = document.querySelector(selector);
      let next = null;
      if (element) {
        const box = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        const shown = box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
        const visible = shown && box.right > 0 && box.bottom > 0
          && box.left < window.innerWidth && box.top < window.innerHeight;
        // Bring a target that sits off screen into view once, then follow it.
        if (shown && !visible && !scrollTried) {
          scrollTried = true;
          element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        }
        if (visible) next = { top: box.top, left: box.left, width: box.width, height: box.height };
      }
      setRect((current) => (sameRect(current, next) ? current : next));
      raf = requestAnimationFrame(measure);
    };
    raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [open, tourId, index, step.target]);

  // Measure the card so placement uses the real height.
  useLayoutEffect(() => {
    if (!open) return;
    const node = cardRef.current;
    if (!node) return;
    const update = () => setCardSize({ w: node.offsetWidth, h: node.offsetHeight });
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, tourId, index]);

  // Remember where focus was before the tour opened.
  useEffect(() => {
    if (!open) return undefined;
    restoreRef.current = document.activeElement;
    return () => {
      const previous = restoreRef.current;
      if (previous instanceof HTMLElement) previous.focus?.({ preventScroll: true });
    };
  }, [open]);

  const canGoBack = index > 0;
  const isLast = index === steps.length - 1;
  const next = useCallback(() => {
    setIndex((current) => Math.min(current + 1, TOURS[tourId].steps.length - 1));
  }, [tourId]);
  const back = useCallback(() => {
    setIndex((current) => Math.max(0, current - 1));
  }, []);

  // Move focus into the card on each step.
  useEffect(() => {
    if (open) cardRef.current?.focus({ preventScroll: true });
  }, [open, tourId, index]);

  // Keyboard: Escape closes, arrows move between steps, Tab stays inside the card.
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); finish(); return; }
      if (event.key === 'ArrowRight') { event.preventDefault(); next(); return; }
      if (event.key === 'ArrowLeft') { event.preventDefault(); back(); return; }
      if (event.key !== 'Tab') return;
      const nodes = [...(cardRef.current?.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])') || [])];
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!cardRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === cardRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, finish, next, back]);

  const placement = useMemo(() => {
    if (!viewport || !cardSize) return { mode: 'center' };
    return placeCard(rect, cardSize, viewport.w, viewport.h, step.placement);
  }, [rect, cardSize, viewport, step.placement]);

  if (!open || typeof document === 'undefined') return null;

  const firstName = String(user?.displayName || '').trim().split(/\s+/)[0] || '';
  const StepIcon = step.icon;
  const pad = 8;
  const spotStyle = rect ? {
    top: Math.round(rect.top - pad),
    left: Math.round(rect.left - pad),
    width: Math.round(rect.width + pad * 2),
    height: Math.round(rect.height + pad * 2),
  } : null;
  const cardStyle = placement.mode === 'floating' ? { left: placement.left, top: placement.top }
    : placement.mode === 'sheet' && placement.maxHeight ? { maxHeight: placement.maxHeight } : undefined;

  return createPortal(
    <div className="onboarding-root" data-tour={tourId}>
      {spotStyle && <div className="onboarding-spot" style={spotStyle} aria-hidden="true" />}
      <section
        key={`${tourId}-${step.id}`}
        ref={cardRef}
        className={'onboarding-card' + (placement.mode === 'center' ? ' is-center' : '') + (placement.mode === 'sheet' ? ' is-sheet' : '') + (placement.mode === 'sheet' && placement.sheetTop ? ' is-top' : '')}
        style={cardStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        aria-describedby="onboarding-body"
        tabIndex={-1}
      >
        <span className="onboarding-glow" aria-hidden="true" />
        <header className="onboarding-head">
          <span className="onboarding-kicker"><i aria-hidden="true" />{step.eyebrow}</span>
          <button type="button" className="onboarding-skip" onClick={finish} aria-label="Skip tour">Skip</button>
        </header>
        <div className="onboarding-body">
          {StepIcon && step.kind !== 'intro' && (
            <span className="onboarding-icon" aria-hidden="true"><StepIcon width="20" height="20" /></span>
          )}
          <h2 id="onboarding-title">{step.title}</h2>
          <p id="onboarding-body">
            {step.kind === 'intro' && firstName ? `Hi ${firstName}. ` : ''}{step.body}
          </p>
          {step.features && (
            <ul className="onboarding-features">
              {step.features.map(({ Icon, label, note }) => (
                <li key={label}>
                  <span aria-hidden="true"><Icon width="16" height="16" /></span>
                  <b>{label}</b>
                  <small>{note}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
        <footer className="onboarding-foot">
          <div className="onboarding-dots" aria-hidden="true">
            {steps.map((item, i) => (
              <i key={item.id} className={i === index ? 'on' : i < index ? 'done' : ''} />
            ))}
          </div>
          <span className="onboarding-count" role="status" aria-live="polite">Step {index + 1} of {steps.length}</span>
          <div className="onboarding-actions">
            {canGoBack && (
              <button type="button" className="onboarding-back" onClick={back}>
                <ArrowLeft width="15" height="15" /><span>Back</span>
              </button>
            )}
            {isLast ? (
              <button type="button" className="primary onboarding-next" onClick={finish}>
                <span>Start exploring</span><Check width="16" height="16" />
              </button>
            ) : (
              <button type="button" className="primary onboarding-next" onClick={next}>
                <span>{index === 0 ? 'Take the tour' : 'Next'}</span>
                <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
