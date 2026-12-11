// The small page the sign-in provider returns the browser to.
// Every value on it comes from outside SYNTH, so every value is escaped. The link is limited to a
// path on this site, and a strict content policy blocks script even if an escape were missed.

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ENTITIES[char]);

const clip = (value, limit) => {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
};

// Only a path on this site is a valid return link. Anything else falls back to /app.
export const safeLink = (value) => {
  const text = String(value ?? '').trim();
  return /^\/(?!\/)[A-Za-z0-9._~\-/?#=&%]*$/.test(text) ? text : '/app';
};

// The provider's error code is shown as text, escaped and short, never as a link or HTML.
export function refusalMessage(code) {
  const text = clip(code, 80);
  if (!text) return 'The service did not allow the sign-in. Nothing was connected.';
  return `The service did not allow the sign-in (${text}). Nothing was connected.`;
}

export function connectionPage({ title = 'SYNTHCODE', message = '', status = 200, link = '/app' } = {}) {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)} · SYNTHCODE</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05070f;color:#e9eeff;font:16px/1.6 system-ui,sans-serif}main{max-width:520px;padding:32px;border:1px solid rgba(130,160,255,.25);border-radius:16px;background:rgba(16,22,46,.7)}h1{font-size:20px;margin:0 0 10px}p{margin:0 0 18px;color:#9eaacb;overflow-wrap:anywhere}a{color:#22d3ee}</style></head><body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p><a href="${escapeHtml(safeLink(link))}">Return to SYNTHCODE</a></main></body></html>`;
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    },
  });
}
