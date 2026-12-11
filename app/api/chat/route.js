import { approved } from '../../../lib/db';
import { maintenanceApiBlock } from '../../../lib/maintenance.js';
import { providerConfig } from '../../../lib/env';
import { classify } from '../../../lib/core';
import { route } from '../../../lib/spark';
import { agentResponse } from '../../../lib/agent';
import { availableTools, toolsPrompt } from '../../../lib/tools';
import { connectionRuntime } from '../../../lib/connection-runtime';
import { connectionsPrompt } from '../../../lib/connections';
import { skillOwners } from '../../../lib/skills-identity';
export const runtime = 'nodejs';
export const maxDuration = 60;

// Accepts plain text or OpenAI-style parts. Images must be inline data URIs (never remote URLs).
function clean(c) {
  if (typeof c === 'string') return c.slice(0, 20000);
  if (!Array.isArray(c)) return '';
  let n = 0;
  const out = [];
  for (const p of c) {
    if (p?.type === 'text') out.push({ type: 'text', text: String(p.text || '').slice(0, 20000) });
    else if (p?.type === 'image_url' && n < 4 && /^data:image\/(jpeg|png|webp|gif);base64,/.test(p.image_url?.url || '') && p.image_url.url.length < 1_300_000) { n++; out.push({ type: 'image_url', image_url: { url: p.image_url.url } }); }
  }
  return out.length ? out : '';
}
const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((p) => p.type === 'text').map((p) => p.text).join(' ') : '');

export async function POST(req) {
  const __maint = await maintenanceApiBlock('/api/chat', req ?? null);
  if (__maint) return __maint;
  // Needs at least one usable configured chat provider.
  const providers = providerConfig();
  if (!providers.active.length) {
    return new Response('SYNTH is temporarily unavailable. Please try again later.', { status: 503 });
  }

  const { messages, system, mode, retry, tools: toolsAllowed } = await req.json().catch(() => ({}));
  if (!Array.isArray(messages) || !messages.length) return new Response('No messages.', { status: 400 });
  const msgs = messages.slice(-20).map((x) => ({ role: x.role === 'assistant' ? 'assistant' : 'user', content: clean(x.content) }));
  // Context detection: images in the payload decide which models are eligible.
  const hasImg = msgs.some((m) => Array.isArray(m.content) && m.content.some((p) => p.type === 'image_url'));
  const m = mode === 'build' ? 'build' : 'chat';

  // Learned guidance: only lessons approved in the admin panel are used.
  let sys = typeof system === 'string' ? system : '';
  const edit = /Current files?:/.test(sys);
  try {
    const ls = await approved(8);
    if (ls.length) sys += "\n\nGuidance learned from past use (advisory only; the user's request and the rules above take priority):\n" + ls.map((l) => '- ' + l.text.slice(0, 300)).join('\n');
  } catch {}
  // Free tools (web search, page reader, weather, calculator...). Off for the formatting retry, and when none are enabled.
  let tools = [];
  try { if (retry !== true && toolsAllowed !== false) tools = await availableTools(); } catch {}
  if (tools.length) sys += toolsPrompt(tools, m);
  // Connected services: the browser id decides which accounts exist, never the request body.
  let external = null;
  try {
    if (retry !== true && toolsAllowed !== false) {
      const owners = skillOwners(req);
      const runtime = await connectionRuntime({ userId: owners.user, workspace: owners.workspace });
      if (runtime.tools.length) {
        tools = [...tools, ...runtime.tools];
        sys += connectionsPrompt(runtime.tools);
        external = {
          ids: new Set(runtime.tools.map((tool) => tool.id)),
          byId: new Map(runtime.tools.map((tool) => [tool.id, tool])),
          run: runtime.run,
        };
      }
    }
  } catch { external = null; }
  const payload = [...(sys ? [{ role: 'system', content: sys.slice(0, 60000) }] : []), ...msgs];

  const lastUser = [...msgs].reverse().find((x) => x.role === 'user');
  const task = classify(textOf(lastUser?.content), { mode: m, hasImg, edit });

  const r = tools.length
    ? await agentResponse({ mode: m, task, hasImg, payload, tools, userText: textOf(lastUser?.content), external })
    : await route({ mode: m, task, hasImg, payload, retry: retry === true });
  // The agent's existing SSE stream carries tool events intact, including bounded website-source metadata.
  // Sources stay in active response state and are not included in the separate activity-history text.
  if (r.ok) return new Response(r.stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'x-synth-tid': r.tid } });
  return new Response(
    hasImg && r.noTargets
      ? 'Image reading is unavailable right now. Please try again shortly, or send your message without an image.'
      : 'SYNTH is busy right now. Please try again in a moment.',
    { status: 503, headers: { 'Retry-After': '5' } }, // a real error, but the client stays usable and can simply retry
  );
}
