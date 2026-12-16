'use client';

import { ArrowUpRight, GitHubMark, Layers, Palette, Plug, Puzzle } from '../lib/icons';
import GitHubIntegrationSettings from './GitHubIntegrationSettings';

// Every integration in one place. A card opens the page where the integration is set up, so the
// same service is never shown twice in two different ways.
const CARDS = [
  {
    id: 'github',
    title: 'GitHub',
    Icon: GitHubMark,
    copy: 'Repositories, imports and pull requests through the SYNTH GitHub App.',
    action: 'Manage GitHub',
    href: '#integration-github',
  },
  {
    id: 'connections',
    title: 'Connections',
    Icon: Plug,
    copy: 'Remote services such as Notion, Slack and Figma, with read-only tools.',
    action: 'Open Connections',
    panel: 'connections',
  },
  {
    id: 'plugins',
    title: 'Plugins',
    Icon: Layers,
    copy: 'Skills, commands and hooks from the Claude plugin directory.',
    action: 'Open Plugins',
    panel: 'plugins',
  },
  {
    id: 'skills',
    title: 'Skills',
    Icon: Puzzle,
    copy: 'The reusable instructions your assistant follows.',
    action: 'Open Skills',
    panel: 'skills',
  },
  {
    id: 'designs',
    title: 'Design systems',
    Icon: Palette,
    copy: 'Saved design rules for the pages SYNTHCODE builds.',
    action: 'Open Design systems',
    panel: 'designs',
  },
];

function CardBody({ title, Icon, copy, action }) {
  return (
    <>
      <span className="int-hub-icon" aria-hidden="true"><Icon size={20} /></span>
      <span className="int-hub-copy"><b>{title}</b><small>{copy}</small></span>
      <span className="int-hub-go">{action} <ArrowUpRight width="13" height="13" /></span>
    </>
  );
}

export default function IntegrationsSettings({ notice = '', onOpenPanel }) {
  return (
    <div className="integration-panel">
      <div className="integration-intro">
        <span className="integration-kicker">SYNTH CONNECT</span>
        <h3>Integrations</h3>
        <p>Every service that connects to SYNTH is here, in one place. A card opens the page where you set it up. GitHub keeps its connection details below.</p>
      </div>

      <div className="int-hub-grid">
        {CARDS.map((card) => (card.href ? (
          <a key={card.id} className="int-hub-card" href={card.href}>
            <CardBody {...card} />
          </a>
        ) : (
          <button key={card.id} type="button" className="int-hub-card" onClick={() => onOpenPanel?.(card.panel)}>
            <CardBody {...card} />
          </button>
        )))}
      </div>

      <section id="integration-github" className="int-hub-github" aria-label="GitHub integration">
        <GitHubIntegrationSettings notice={notice} />
      </section>
    </div>
  );
}
