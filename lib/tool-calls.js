// Tool calls can arrive two ways: the <tool_call>{...}</tool_call> text SYNTH asks models for, or the
// OpenAI-style tool_calls deltas some providers emit instead. Both become the same { tool, input } shape
// here, so the answer loop never has to care which one the model chose.
export function parseCall(raw) {
  const s = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const j = JSON.parse(s);
    const tool = String(j.tool || j.name || '').trim();
    if (!tool) return { error: 'The tool call had no "tool" id.' };
    let input = j.input ?? j.arguments ?? j.args ?? j.parameters ?? {};
    if (typeof input === 'string') { try { input = JSON.parse(input); } catch { input = {}; } }
    return { tool, input };
  } catch { return { error: 'The tool call was not valid JSON.' }; }
}

// Cloudflare Workers AI puts the whole {"tool":...,"input":...} object in the function name and leaves
// arguments empty; other providers send a plain tool id with JSON arguments. Handle both.
export function nativeCalls(slots) {
  return (Array.isArray(slots) ? slots : []).filter(Boolean).map((slot) => {
    const name = String(slot.name || '').trim();
    const args = String(slot.args || '').trim();
    if (name.startsWith('{')) return parseCall(name);
    if (!name) return { error: 'The tool call had no "tool" id.' };
    if (!args || args === '{}') return { tool: name, input: {} };
    try { return { tool: name, input: JSON.parse(args) }; } catch { return parseCall(name); }
  });
}
