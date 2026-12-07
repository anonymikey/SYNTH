'use client';
import { useState } from 'react';
import { sanitizeSources } from '../lib/sources';

// Each site shows its own favicon, served by a keyless icon service; a site with no icon keeps a coloured
// letter tile instead, so a result never renders an empty box.
function Monogram({ host, small }) {
  let hue = 0;
  for (let i = 0; i < String(host || '').length; i += 1) hue = (hue * 31 + String(host || '').charCodeAt(i)) % 360;
  return <span className={'src-mono' + (small ? ' sm' : '')} style={{ '--h': hue, '--h2': (hue + 42) % 360 }} aria-hidden="true">{String(host || '').charAt(0).toUpperCase() || '•'}</span>;
}

function SiteIcon({ host, small }) {
  const [failed, setFailed] = useState(false);
  if (!host || failed) return <Monogram host={host} small={small} />;
  return (
    <span className={'src-icon' + (small ? ' sm' : '')} aria-hidden="true">
      <img
        src={`https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`}
        alt=""
        width={small ? 12 : 16}
        height={small ? 12 : 16}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

export function SourceCards({ sources }) {
  const items = sanitizeSources(sources);
  if (!items.length) return null;
  return (
    <div className="source-preview-cards" role="list">
      {items.map((source) => (
        <article className="source-preview-card" role="listitem" key={source.url}>
          <a href={source.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${source.title} on ${source.host} in a new tab`}>
            <SiteIcon host={source.host} />
            <span className="source-preview-body">
              <span className="source-preview-top"><strong>{source.title}</strong></span>
              {source.snippet && <span className="source-preview-snippet">{source.snippet}</span>}
              <span className="source-preview-foot">
                <span className="source-preview-host">{source.host}</span>
                <span className="source-preview-open">Open <span aria-hidden="true">↗</span></span>
              </span>
            </span>
          </a>
        </article>
      ))}
    </div>
  );
}

export default function SourcesDisclosure({ sources }) {
  const items = sanitizeSources(sources);
  if (!items.length) return null;
  const hosts = [...new Set(items.map((source) => source.host))].slice(0, 3);
  return (
    <details className="sources-disclosure">
      <summary>
        <span className="sources-disclosure-mark" aria-hidden="true"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.1" /><path d="M2.9 10h14.2M10 2.9c2.1 2 3.1 4.3 3.1 7.1s-1 5.1-3.1 7.1c-2.1-2-3.1-4.3-3.1-7.1s1-5.1 3.1-7.1Z" /></svg></span>
        <span>Sources</span>
        <span className="sources-disclosure-count">{items.length}</span>
        {hosts.length > 0 && <span className="src-stack">{hosts.map((host) => <SiteIcon key={host} host={host} small />)}</span>}
        <svg className="sources-disclosure-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7.5 5 5 5-5" /></svg>
      </summary>
      <div className="sources-disclosure-body">
        <p className="sources-disclosure-note">Sources used for this response</p>
        <SourceCards sources={items} />
      </div>
    </details>
  );
}
