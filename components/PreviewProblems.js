'use client';
import { PREVIEW_KIND_LABEL } from '../lib/preview-probe';

// What the running preview reported: script errors, failed resources and a blank page.
export default function PreviewProblems({ issues, busy, onFix, onDismiss }) {
  if (!issues || !issues.length) return null;
  const count = issues.length;
  return (
    <section className="preview-problems" aria-label="Preview problems">
      <div className="preview-problems-head">
        <span className="preview-problems-mark" aria-hidden="true">!</span>
        <b role="status" aria-live="polite">{count} preview problem{count === 1 ? '' : 's'}</b>
        <button type="button" className="preview-problems-close" onClick={onDismiss} aria-label="Dismiss preview problems" title="Dismiss">×</button>
      </div>
      <ul className="preview-problems-list">
        {issues.map((issue, index) => (
          <li key={`${issue.kind}-${index}`}>
            <i className={'preview-problem-kind ' + issue.kind}>{PREVIEW_KIND_LABEL[issue.kind] || 'Problem'}</i>
            <span title={issue.text}>{issue.text}</span>
          </li>
        ))}
      </ul>
      <div className="preview-problems-actions">
        <button type="button" className="primary" onClick={onFix} disabled={busy}>{busy ? 'Working…' : 'Ask SYNTHCODE to fix'}</button>
        <small>Captured from the running preview.</small>
      </div>
    </section>
  );
}
