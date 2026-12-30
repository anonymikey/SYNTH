'use client';
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'synth-first-run-checklist-v1';
const ITEMS = [
  { id: 'chat', label: 'Start your first chat in SYNTH Assistant' },
  { id: 'project', label: 'Create your first SYNTHCODE project' },
  { id: 'settings', label: 'Open Settings and personalize your workspace' },
  { id: 'export', label: 'Export or review your account data' },
];

export default function FirstRunChecklist({ onOpenSettings }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState({});

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      setDone(saved && typeof saved === 'object' ? saved : {});
      setOpen(localStorage.getItem('synth-first-run-seen') !== '1');
    } catch {
      setOpen(true);
    }
  }, []);

  function toggle(id) {
    setDone((current) => {
      const next = { ...current, [id]: !current[id] };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  function dismiss() {
    setOpen(false);
    try { localStorage.setItem('synth-first-run-seen', '1'); } catch {}
  }

  if (!open) return null;

  const completed = ITEMS.filter((item) => done[item.id]).length;

  return (
    <aside className="first-run-checklist" role="region" aria-label="First-run checklist">
      <header>
        <h2>Getting started</h2>
        <button type="button" onClick={dismiss} aria-label="Dismiss checklist">Close</button>
      </header>
      <p>{completed} of {ITEMS.length} complete</p>
      <ul>
        {ITEMS.map((item) => (
          <li key={item.id}>
            <label>
              <input type="checkbox" checked={Boolean(done[item.id])} onChange={() => toggle(item.id)} />
              <span>{item.label}</span>
            </label>
          </li>
        ))}
      </ul>
      {onOpenSettings && (
        <button type="button" onClick={() => onOpenSettings('personalization')}>Open settings</button>
      )}
    </aside>
  );
}

export { default as OnboardingChecklist } from './FirstRunChecklist';
export { default as FirstRunGuide } from './FirstRunChecklist';