// Decides when a plain chat message is really a request to create an image, so the composer never
// needs a separate image mode. Also cleans the prompt and curates the reply that follows the image.

const VISUAL_NOUN = /\b(?:image|picture|pic|photo|photograph|illustration|drawing|sketch|artwork|art|logo|icon|emblem|poster|banner|flyer|wallpaper|thumbnail|cover art|concept art|sticker|avatar|portrait|scene|mockup|graphic|postcard|infographic)\b/i;
const SPECIFIC_NOUN = /\b(?:logo|icon|emblem|poster|banner|flyer|wallpaper|thumbnail|cover art|sticker|avatar|portrait|scene|mockup|illustration|drawing|artwork|infographic|concept art|postcard|graphic)\b/i;
const INHERENT_VERB = /\b(?:draw|paint|sketch|illustrate|visuali[sz]e)\b/i;
const CREATE_VERB = /\b(?:create|generate|make|design|render|produce|imagine|craft|compose|show|take)\b/i;
const WANT_VERB = /\b(?:want|need|looking for|would love)\b/i;
const POLITE = /^(?:hey|hi|hello|ok(?:ay)?|please|could you|can you|would you|will you|i(?:'d| would) love you to|i(?:'d| would) like you to|i want you to|i need you to|i(?:'d| would) love|i(?:'d| would) like|i want|i need)\b[\s,:-]*/i;
const QUESTION_START = /^(?:what|what's|why|how|when|where|which|who|whose|is|are|was|were|does|do|did|should|shall|may|might|explain|describe|tell me about|define|compare|list)\b/i;
const NON_VISUAL = /\b(?:alt text|image prompt|image tag|prompt|component|function|endpoint|api|route|schema|database|table|button|form|html|css|javascript|typescript|react|next\.?js|python|script|class|regex|sql|essay|email|blog post|tweet|metadata|sitemap|cover letter|resume|username|password)\b/i;
const GENERIC = /^(?:an?|the)?\s*(?:images?|pictures?|pics?|photos?|photographs?|illustrations?|drawings?|sketches?|art|artwork|graphics?|renders?|things?|stuff)$/i;
const PRONOUN_SUBJECT = /^(?:it|this|that|them|these|those)\b/i;
const EDIT_VERB = /^(?:make|change|edit|adjust|add|remove|delete|replace|swap|update|modify|keep|shift|move|zoom|crop|brighten|darken|lighten|increase|reduce|decrease|turn|give|restyle|refine|simplify|blur|sharpen|enlarge|rotate|recolou?r|extend|redo|darker|lighter|warmer|cooler)\b/i;
const EDIT_PHRASE = /\b(?:make it|change it|make the|change the|add a|add some|remove the|get rid of|less |more |instead|turn it|swap the|keep the|can you (?:make|change|add|remove)|could you (?:make|change|add|remove))\b/i;

function tidy(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function stripPolite(text) {
  let out = text;
  for (let i = 0; i < 3; i += 1) {
    const next = out.replace(POLITE, '');
    if (next === out) break;
    out = next;
  }
  return out.trim();
}

// Turns "Can you draw me an image of a neon fox?" into "a neon fox".
export function normalizePrompt(value) {
  let out = tidy(value).replace(/^[\s"'“”]+|[\s"'“”]+$/g, '');
  out = stripPolite(out);
  out = out.replace(/^(?:me|us)\s+/i, '');
  out = out.replace(/^(?:draw|paint|sketch|illustrate|visuali[sz]e|create|generate|make|design|render|produce|imagine|craft|compose|show|take)\b\s*/i, '');
  out = out.replace(/^(?:me|us)\s+/i, '');
  out = out.replace(/^(?:an?|the)?\s*(?:image|picture|pic|photo|photograph|illustration|drawing|sketch|artwork|graphic|render)\s+(?:of|showing|with)\s+/i, '');
  out = out.replace(/\b(?:for me|for us|please)\b[.!?]*$/i, '').trim();
  out = out.replace(/[.!?]+$/, '').trim();
  return out.slice(0, 2000);
}

// Returns { prompt } when the message asks for a new image, otherwise null.
export function detectImageRequest(value) {
  const raw = tidy(value);
  if (!raw || raw.length > 1200 || raw.includes('```')) return null;
  const command = raw.match(/^\/(?:image|imagine|draw)\s+([\s\S]+)$/i);
  if (command) {
    const prompt = normalizePrompt(command[1]);
    return prompt && prompt.length > 1 && !GENERIC.test(prompt) ? { prompt } : null;
  }
  const text = stripPolite(raw);
  if (!text || QUESTION_START.test(text)) return null;
  const hasNoun = VISUAL_NOUN.test(text);
  const inherent = INHERENT_VERB.test(text) && !/^(?:i|we)\b/i.test(text) && text.split(/\s+/).length > 1;
  const creates = CREATE_VERB.test(text);
  const wanted = hasNoun && WANT_VERB.test(text);
  const terse = /^(?:an?|the)?\s*(?:image|picture|photo|illustration|drawing|artwork|poster|logo|scene|wallpaper|sticker|avatar)\s+(?:of|showing|with)\b/i.test(text);
  if (!((hasNoun && creates) || inherent || wanted || terse)) return null;
  if (NON_VISUAL.test(text) && !SPECIFIC_NOUN.test(text)) return null;
  const prompt = normalizePrompt(text);
  if (prompt.length < 2 || GENERIC.test(prompt) || PRONOUN_SUBJECT.test(prompt)) return null;
  if (INHERENT_VERB.test(prompt) || CREATE_VERB.test(prompt)) return null;
  return { prompt };
}

// Returns { change } for a short follow-up that tweaks the previous image ("make the sky purple").
export function detectImageEdit(value) {
  const raw = tidy(value);
  if (!raw || raw.length > 300 || raw.includes('```')) return null;
  if (detectImageRequest(raw)) return null;
  const text = stripPolite(raw);
  if (!text || QUESTION_START.test(text)) return null;
  if (/^(?:i|we)\b/i.test(text)) return null;
  if (!EDIT_VERB.test(text) && !EDIT_PHRASE.test(text)) return null;
  const change = text.replace(/\b(?:please)\b[.!?]*$/i, '').replace(/[.!?]+$/, '').trim();
  return change.length > 1 ? { change } : null;
}

// Folds a follow-up change into the prompt that produced the image, keeping the change intact.
export function editPrompt(base, change) {
  const head = tidy(base);
  const tail = tidy(change).replace(/[.!?]+$/, '');
  if (!tail) return head.slice(0, 2000);
  if (!head) return tail.slice(0, 2000);
  const room = Math.max(0, 1900 - tail.length);
  return `${head.slice(0, room).trim()}${head.length > room ? '…' : '.'} Change: ${tail}`.replace(/\s+/g, ' ').trim().slice(0, 2000);
}

export function imageKind(prompt) {
  const text = tidy(prompt);
  if (/\b(?:logo|icon|emblem|brand mark)\b/i.test(text)) return 'logo';
  if (/\b(?:poster|flyer|banner|cover art|thumbnail|album cover)\b/i.test(text)) return 'poster';
  if (/\b(?:portrait|headshot|avatar|selfie)\b/i.test(text)) return 'portrait';
  if (/\b(?:ui|interface|dashboard|app screen|wireframe)\b/i.test(text)) return 'interface concept';
  if (/\b(?:product|mockup|packaging|bottle|sneaker|watch)\b/i.test(text)) return 'product shot';
  if (/\b(?:landscape|scene|mountain|forest|beach|city|sunset|sky|space|galaxy|ocean|desert|river)\b/i.test(text)) return 'scene';
  if (/\b(?:illustration|drawing|sketch|art|artwork|painting|cartoon|anime)\b/i.test(text)) return 'illustration';
  return 'image';
}

function subjectOf(prompt, max = 140) {
  const clean = tidy(String(prompt || '').replace(/[*_`#>[\]]/g, ''));
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

// The assistant's reply next to a finished image.
export function imageCaption(prompt, { action = 'create', change = '' } = {}) {
  const kind = imageKind(String(prompt || '').split(/\. Change:/)[0]);
  const subject = subjectOf(prompt);
  if (action === 'edit') {
    const what = subjectOf(change, 90);
    return `Here's the updated ${kind} with your change${what ? ` — “${what}”` : ''}.\n\nTell me another change in the message box, or use **Edit**, **Regenerate**, **Download** and **Share** on the image.`;
  }
  if (action === 'regenerate') {
    return `Here's a new take on your ${kind}${subject ? ` — “${subject}”` : ''}.\n\nUse **Edit** to describe a change, **Regenerate** for another version, or **Download**/**Share** to use it elsewhere.`;
  }
  return `Here's the ${kind} I made from your description${subject ? ` — “${subject}”` : ''}.\n\nWant it different? Describe the change in the message box, or use **Edit**, **Regenerate**, **Download** and **Share** on the image.`;
}
