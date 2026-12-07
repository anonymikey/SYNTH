import { Check, Close, Wrench, Search, Globe, Monitor, Play, Folder, Flask } from '../lib/icons';
import { SourceCards } from './SourcePreview';

const first = (input) => { const v = Object.values(input || {}).find((x) => typeof x === 'string' || typeof x === 'number'); return v === undefined ? '' : String(v); };

// The row icon says what kind of work was done, so a search does not look the same as a page read.
const KINDS = [
  [/^web#search/, Search],
  [/^web#render/, Monitor],
  [/^web#read/, Globe],
  [/^youtube#/, Play],
  [/^(?:github|gitlab|npm|cdnjs|pypi|crates)#/, Folder],
  [/^(?:calc|math)/, Flask],
];
const iconFor = (id) => (KINDS.find(([pattern]) => pattern.test(String(id || ''))) || [null, Wrench])[1];

// The tools used for an answer: one row each, with live state; open a row to see the input and a result preview.
export default function ToolRuns({ tools, compact }) {
  if (!tools || !tools.length) return null;
  return (
    <div className={'toolruns' + (compact ? ' compact' : '')} aria-label="Tools used">
      {tools.map((t) => {
        const Kind = iconFor(t.tool || t.id);
        const found = t.sources?.length || 0;
        return (
          <details key={t.id} className={'tcall ' + t.state}>
            <summary>
              <span className="tico">{t.state === 'running' ? <i className="fspin" /> : t.state === 'done' ? <Check width="14" height="14" /> : <Close width="14" height="14" />}</span>
              <span className="tkind"><Kind width="14" height="14" /></span>
              <b>{t.label || t.tool}</b>
              <span className="tin">{first(t.input)}</span>
              {t.state === 'done' && found > 0 && <span className="tsrc">{found} {found === 1 ? 'source' : 'sources'}</span>}
              <em>{t.state === 'running' ? 'working…' : (t.ms || 0) + ' ms'}</em>
            </summary>
            <div className="tbody">
              <small>Input</small>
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
