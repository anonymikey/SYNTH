// Watches the SYNTHCODE preview frame and reports runtime problems back to the workspace.
// The probe is added to the preview copy of the page only. Project files never contain it.

export const PREVIEW_SOURCE = 'synth-preview';

export const PREVIEW_KIND_LABEL = {
  error: 'Script error',
  rejection: 'Promise',
  resource: 'Missing file',
  blank: 'Blank page',
};

// A short, stable id for one preview document. A report from an old document never matches the new one.
export function previewNonce(value) {
  const text = String(value || '');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(36);
}

export function probeScript(nonce) {
  return `<script data-synth-probe="1">
(function () {
  var nonce = ${JSON.stringify(String(nonce || ''))};
  var sent = {}, count = 0;
  function post(kind, text) {
    var value = String(text == null ? '' : text).replace(/[\\n\\r\\t ]+/g, ' ').trim().slice(0, 300);
    if (!value) return;
    var key = kind + '|' + value;
    if (sent[key] || count > 24) return;
    sent[key] = 1; count += 1;
    try { parent.postMessage({ source: 'synth-preview', nonce: nonce, kind: kind, text: value }, '*'); } catch (e) {}
  }
  window.addEventListener('error', function (event) {
    var target = event.target;
    if (target && target !== window && (target.src || target.href)) {
      post('resource', 'Could not load ' + (target.src || target.href));
      return;
    }
    var where = event.lineno ? ' (line ' + event.lineno + ')' : '';
    post('error', (event.message || 'Script error') + where);
  }, true);
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    post('rejection', reason && reason.message ? reason.message : String(reason));
  });
  function checkBlank() {
    var body = document.body;
    if (!body) { post('blank', 'The page has no body content.'); return; }
    var text = (body.innerText || '').trim();
    var visual = body.querySelectorAll('img,svg,canvas,video,iframe,input,button,select,textarea');
    if (!text && !visual.length) post('blank', 'The page shows no text and no controls.');
  }
  function ready() {
    try { parent.postMessage({ source: 'synth-preview', nonce: nonce, kind: 'ready' }, '*'); } catch (e) {}
    setTimeout(checkBlank, 700);
  }
  if (document.readyState === 'complete') ready();
  else window.addEventListener('load', ready);
})();
</script>`;
}

// Adds the probe to a preview page. Running it twice keeps one probe.
export function withPreviewProbe(html, nonce) {
  const page = String(html || '');
  if (!page || page.includes('data-synth-probe')) return page;
  const probe = probeScript(nonce);
  const head = page.match(/<head\b[^>]*>/i);
  if (head) {
    const at = head.index + head[0].length;
    return page.slice(0, at) + '\n' + probe + page.slice(at);
  }
  const body = page.match(/<body\b[^>]*>/i);
  if (body) {
    const at = body.index + body[0].length;
    return page.slice(0, at) + '\n' + probe + page.slice(at);
  }
  return probe + '\n' + page;
}

// Reads one report from the frame. Returns { kind, text } or null.
export function readPreviewReport(data, nonce) {
  if (!data || typeof data !== 'object' || data.source !== PREVIEW_SOURCE) return null;
  if (String(data.nonce || '') !== String(nonce || '')) return null;
  if (data.kind === 'ready') return { kind: 'ready', text: '' };
  if (typeof data.kind !== 'string' || typeof data.text !== 'string') return null;
  const text = data.text.replace(/\s+/g, ' ').trim().slice(0, 300);
  return text ? { kind: data.kind, text } : null;
}

// One short line the model can act on, plus a deduplicated list.
export function previewIssueLines(issues) {
  return (Array.isArray(issues) ? issues : [])
    .filter((issue) => issue && issue.text)
    .map((issue) => `${PREVIEW_KIND_LABEL[issue.kind] || 'Problem'}: ${issue.text}`);
}
