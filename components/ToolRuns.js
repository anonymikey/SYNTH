'use client';
import { useState } from 'react';
import { Check, Close, Wrench, Search, Globe, Monitor, Play, Folder, Flask } from '../lib/icons';
import { SourceCards } from './SourcePreview';

const first = (input) => { const v = Object.values(input || {}).find((x) => typeof x === 'string' || typeof x === 'number'); return v === undefined ? '' : String(v); };
const args = (input) => {
  const text = JSON.stringify(input || {});
  if (text === '{}') return 'no arguments';
  return text.length > 140 ? `${text.slice(0, 139)}…` : text;
};

// The row icon says what kind of work was done, so a search does not look the same as a page read.
const KINDS = [
  [/^web#search/, Search],
  [/^web#render/, Monitor],
  [/^web#read/, Globe],
  [/^youtube#/, Play],
  [/^(?:github|gitlab|npm|cdnjs|pypi|crates)#/, Folder],
  [/^(?:calc|math)/, Flask],
  [/^mcp:/, Globe],
];
const iconFor = (id) => (KINDS.find(([pattern]) => pattern.test(String(id || ''))) || [null, Wrench])[1];

// A connected call did not run: the user must accept that their request text leaves SYNTH.
function ConsentRow({ row }) {
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');

  async function allow() {
    setState('saving'); setError('');
    try {
      const response = await fetch('/api/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'consent', connectionId: row.connectionId, accept: true }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        setError(data.error || 'The connection could not be allowed.');
        setState('idle');
        return;
      }
      setState('allowed');
    } catch {
      setError('The connection could not be allowed. Check your connection and try again.');
      setState('idle');
    }
  }

  return (
    <div className="tcall consent" role="group" aria-label="Connection approval">
      <p className="tnotice">{row.notice || `This connection sends your request text to ${row.host || 'the server'}.`}</p>
      {state === 'allowed'
        ? <p className="tok" role="status">Allowed. Ask the same question again to use this connection.</p>
        : <button type="button" className="tallow" onClick={() => { void allow(); }} disabled={state === 'saving'}>{state === 'saving' ? 'Allowing…' : `Allow ${row.name || 'this connection'}`}</button>}
      {error && <p className="terr" role="alert">{error}</p>}
    </div>
  );
}

// The tools used for an answer: one row each, with live state; open a row to see the input and a result preview.
export default function ToolRuns({ tools, compact }) {
  if (!tools || !tools.length) return null;
  return (
    <div className={'toolruns' + (compact ? ' compact' : '')} aria-label="Tools used">
      {tools.map((t) => {
        if (t.state === 'consent') return <ConsentRow key={t.id} row={t} />;
        const Kind = iconFor(t.tool || t.id);
        const found = t.sources?.length || 0;
        return (
          <details key={t.id} className={'tcall ' + t.state}>
            <summary>
              <span className="tico">{t.state === 'running' ? <i className="fspin" /> : t.state === 'done' ? <Check width="14" height="14" /> : <Close width="14" height="14" />}</span>
              <span className="tkind"><Kind width="14" height="14" /></span>
              <b>{t.label || t.tool}</b>
              {t.connection
                ? <span className="targs" title="Arguments sent with this call">{args(t.input)}</span>
                : <span className="tin">{first(t.input)}</span>}
              {t.state === 'done' && found > 0 && <span className="tsrc">{found} {found === 1 ? 'source' : 'sources'}</span>}
              <em>{t.state === 'running' ? 'working…' : (t.ms || 0) + ' ms'}</em>
            </summary>
            <div className="tbody">
              <small>{t.connection ? 'Arguments sent to the server' : 'Input'}</small>
              <pre>{JSON.stringify(t.input || {}, null, 2)}</pre>
              {t.state === 'done' && (<><small>{t.summary || 'Result'}</small>{t.sources?.length ? <SourceCards sources={t.sources} /> : <pre>{t.preview}</pre>}</>)}
              {t.state === 'error' && <p className="terr">{t.error}</p>}
            </div>
          </details>
        );
      })}
    </div>
  );
}
