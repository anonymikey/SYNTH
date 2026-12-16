'use client';
import { useRef, useState, useEffect } from 'react';
import { streamChat, applyToolEvent } from '../lib/stream';
import { track } from '../lib/track';
import { withImages } from '../lib/images';
import { useAttach, Thumbs, AttachButton } from './Attach';
import VoiceInput from './VoiceInput';
import AnimatedTextarea from './AnimatedTextarea';
import Markdown from './Markdown';
import ResponseToolbar from './ResponseToolbar';
import ToolRuns from './ToolRuns';
import SourcesDisclosure from './SourcePreview';
import NotificationSetupBanner from './NotificationSetupBanner';
import { useFollow } from '../lib/follow';
import { Up, Stop, ArrowDown } from '../lib/icons';
import { safeFrontendText } from '../lib/brand-view.js';
import { reportTaskNotification } from '../lib/notifications';
import ImageProgress from './ImageProgress';
import GeneratedImage from './GeneratedImage';
import { detectImageRequest, detectImageEdit, editPrompt, imageCaption } from '../lib/image-intent';
import { useAutosave } from '../lib/use-autosave';
import { serializeChatMessages, chatTitle } from '../lib/saved-items';
import { createSaved, updateSaved } from '../lib/saved-client';

const SYSTEM = `You are SYNTH ASSISTANT: clear, concise and honest. Use Markdown (short paragraphs, lists, fenced code blocks with a language) when it helps.
When the user shares images: look closely, describe what is actually visible, transcribe any text exactly, read charts and tables carefully, and say so when something is unclear or cut off instead of guessing.`;
const IDEAS = ['Explain neural networks simply', 'Help me debug code', 'Create a neon fox logo', 'Describe an image I share'];
const ASSISTANT_TEXT_PROMPTS = ['Ask SYNTH anything…', 'Help me debug a code issue…', 'Create a neon fox logo…', 'Describe an image to create…'];
const newId = () => globalThis.crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));

// Only the most recent image message (within the last 6 turns) keeps its pixels, to stay under request limits.
function toApi(msgs) {
  const last = msgs.map((m) => (m.images?.length ? 1 : 0)).lastIndexOf(1);
  return msgs.map((m, i) => ({ role: m.role, content: m.role === 'user' && i === last && i >= msgs.length - 6 ? withImages(m.content, m.images, 'Describe this image.') : m.content }));
}

export default function Chat({ seed, resetKey = 0, opened = null, onSaved = null }) {
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [err, setErr] = useState('');
  const a = useAttach();
  const ctl = useRef(null);
  const mediaCtl = useRef(null);
  const busyRef = useRef(false);
  const mediaBusyRef = useRef(false);
  const sequence = useRef(0);
  const conversationId = useRef('');
  const box = useRef(null);
  const seeded = useRef(false);
  const follow = useFollow(msgs);
  const msgsRef = useRef(msgs);
  msgsRef.current = msgs;
  const savedMessages = serializeChatMessages(msgs);
  const savedSignature = savedMessages.length ? JSON.stringify({ title: chatTitle(savedMessages), messages: savedMessages }) : '';
  const autosave = useAutosave({
    enabled: !busy && !mediaBusy && savedMessages.length > 0,
    signature: savedSignature,
    save: async ({ id }) => {
      const messages = serializeChatMessages(msgsRef.current);
      if (!messages.length) return null;
      const payload = { title: chatTitle(messages), messages };
      const chat = id ? await updateSaved('chats', id, payload) : await createSaved('chats', payload);
      return chat ? { id: chat.id } : null;
    },
    onSaved,
  });

  function getConversationId() {
    if (!conversationId.current) conversationId.current = newId();
    return conversationId.current;
  }

  useEffect(() => { if (seed && !seeded.current) { seeded.current = true; send(seed); } }, [seed]);
  // "New chat" in the sidebar starts a clean conversation.
  useEffect(() => { if (resetKey > 0) clearChat(); }, [resetKey]);
  // A saved chat chosen from the sidebar opens its messages.
  useEffect(() => { if (opened?.chat) loadChat(opened.chat); }, [opened?.key]);
  useEffect(() => { const t = box.current; if (t) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 180) + 'px'; } }, [input]);

  async function runText(baseMessages, loggedPrompt, { replaceIndex = null, original = null } = {}) {
    if (busyRef.current || mediaBusyRef.current) return;
    busyRef.current = true;
    setBusy(true); setErr(''); follow.down(false);
    const runId = ++sequence.current;
    const clientId = newId();
    let taskState = 'failed';
    reportTaskNotification(clientId, 'assistant', 'started');
    const expectedClientId = original?.clientId;
    const meta = {};
    let tools = [], latest = '';
    ctl.current = new AbortController();

    const patchTarget = (patch) => setMsgs((current) => {
      if (runId !== sequence.current) return current;
      if (replaceIndex == null) return [...baseMessages, { role: 'assistant', content: latest, tools, clientId, ...patch }];
      const existing = current[replaceIndex];
      if (!existing || existing.clientId !== clientId) return current;
      const next = current.slice();
      next[replaceIndex] = { ...existing, content: latest, tools, ...patch };
      return next;
    });

    if (replaceIndex == null) setMsgs([...baseMessages, { role: 'assistant', content: '', tools: [], clientId, complete: false }]);
    else setMsgs((current) => {
      if (runId !== sequence.current || current[replaceIndex]?.clientId !== expectedClientId) return current;
      const next = current.slice();
      next[replaceIndex] = { ...current[replaceIndex], content: '', tools: [], clientId, regenerating: true, complete: false };
      return next;
    });

    const show = () => patchTarget({ complete: false, ...(replaceIndex != null ? { regenerating: true } : {}) });
    try {
      const full = await streamChat({ messages: toApi(baseMessages), system: SYSTEM, mode: 'chat' }, (text) => { latest = text; show(); }, ctl.current.signal, meta, (event) => { tools = applyToolEvent(tools, event); show(); });
      const eventId = await track({
        mode: 'chat', prompt: loggedPrompt, reply: full, model: 'auto', tid: meta.tid,
        conversationId: getConversationId(), excludeFromLearning: tools.some((tool) => tool.excludeFromLearning === true), ...(original?.id ? { regeneratedFrom: original.id } : {}),
      });
      patchTarget({ id: eventId, complete: true, regenerating: false, fb: 0, feedback: null, ...(original?.id ? { regeneratedFrom: original.id } : {}) });
      taskState = 'completed';
    } catch (error) {
      taskState = error.name === 'AbortError' ? 'stopped' : 'failed';
      if (runId === sequence.current) {
        if (error.name === 'AbortError') {
          if (replaceIndex != null && original) {
            setMsgs((current) => current[replaceIndex]?.clientId === clientId ? current.map((item, index) => index === replaceIndex ? original : item) : current);
          } else {
            setMsgs(latest ? [...baseMessages, { role: 'assistant', content: latest, tools, clientId, complete: false, interrupted: true }] : baseMessages);
          }
        } else if (replaceIndex != null && original) {
          setMsgs((current) => current[replaceIndex]?.clientId === clientId ? current.map((item, index) => index === replaceIndex ? original : item) : current);
          setErr(safeFrontendText('Regeneration failed. The previous response is unchanged. ' + error.message.slice(0, 300)));
        } else {
          setMsgs(baseMessages);
          setErr(safeFrontendText(error.message.slice(0, 400)));
          track({ mode: 'chat', prompt: loggedPrompt, reply: '[ERROR] ' + error.message, model: 'auto', error: true, tid: meta.tid, conversationId: getConversationId(), excludeFromLearning: tools.some((tool) => tool.excludeFromLearning === true) });
        }
      }
    } finally {
      reportTaskNotification(clientId, 'assistant', taskState);
      if (runId === sequence.current) {
        busyRef.current = false; setBusy(false); ctl.current = null;
      }
    }
  }

  function send(override) {
    const text = (override ?? input).trim();
    if ((!text && !a.images.length) || busyRef.current || mediaBusyRef.current) return;
    const images = [...a.images];
    const next = [...msgs, { role: 'user', content: text, images }];
    // SYNTH works out the intent itself: a described image is generated, a short follow-up edits the
    // previous image, and everything else stays a normal conversation.
    const request = text && !images.length ? detectImageRequest(text) : null;
    const lastImage = request ? null : [...msgs].reverse().find((message) => message.generatedImage && message.imagePrompt);
    const edit = text && !images.length && lastImage ? detectImageEdit(text) : null;
    setInput(''); a.clear();
    if (request) { runImage(request.prompt, { next, action: 'create' }); return; }
    if (edit) { runImage(editPrompt(lastImage.imagePrompt, edit.change), { next, action: 'edit', change: edit.change }); return; }
    const api = toApi(next);
    const hasImg = api.some((message) => Array.isArray(message.content));
    const logged = (text || 'image') + (hasImg ? ` [${images.length || 'earlier'} image]` : '');
    runText(next, logged);
  }

  async function regenerateResponse(index) {
    if (busyRef.current || mediaBusyRef.current) return;
    const original = msgs[index];
    if (!original || original.role !== 'assistant' || !original.complete || original.regenerating) return;
    const prefix = msgs.slice(0, index);
    const userTurn = [...prefix].reverse().find((message) => message.role === 'user');
    if (!userTurn) { setErr('This response has no preceding user turn to regenerate from.'); return; }
    await runText(prefix, userTurn.content || '[image prompt]', { replaceIndex: index, original });
  }

  async function runImage(prompt, { next = null, replaceIndex = null, original = null, action = 'create', change = '' } = {}) {
    if (busyRef.current || mediaBusyRef.current || !prompt.trim()) return;
    mediaBusyRef.current = true; setMediaBusy(true); setErr(''); follow.down(false);
    const runId = ++sequence.current;
    const clientId = newId();
    let taskState = 'failed';
    reportTaskNotification(clientId, 'assistant', 'started');
    const expectedClientId = original?.clientId;
    const transcript = next || msgs;
    const ctlr = new AbortController();
    mediaCtl.current = ctlr;
    if (replaceIndex == null) setMsgs([...transcript, { role: 'assistant', content: '', generatingImage: true, imageAction: action, imagePrompt: prompt, clientId, complete: false }]);
    else setMsgs((current) => {
      if (current[replaceIndex]?.clientId !== expectedClientId) return current;
      const updated = current.slice();
      updated[replaceIndex] = { ...current[replaceIndex], content: '', generatedImage: null, generatingImage: true, imageAction: action, imagePrompt: prompt, regenerating: true, clientId, complete: false };
      return updated;
    });
    try {
      const response = await fetch('/api/image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: prompt.trim() }), signal: ctlr.signal });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(safeFrontendText(data.error || 'Image generation failed.'));
      const eventId = await track({ mode: 'chat', prompt: '[image generation request]', reply: '[generated image]', model: data.model || 'image-generation', tid: data.tid, conversationId: getConversationId(), ...(original?.id ? { regeneratedFrom: original.id } : {}) });
      const done = { role: 'assistant', content: imageCaption(prompt, { action, change }), generatedImage: data.image, imagePrompt: prompt, imageAction: action, id: eventId, clientId, complete: true, fb: 0, feedback: null, ...(original?.id ? { regeneratedFrom: original.id } : {}) };
      if (runId === sequence.current) setMsgs((current) => {
        if (replaceIndex == null) return [...transcript, done];
        if (current[replaceIndex]?.clientId !== clientId) return current;
        const updated = current.slice(); updated[replaceIndex] = done; return updated;
      });
      taskState = 'completed';
    } catch (error) {
      taskState = error.name === 'AbortError' ? 'stopped' : 'failed';
      if (runId === sequence.current) {
        if (replaceIndex != null && original) setMsgs((current) => current[replaceIndex]?.clientId === clientId ? current.map((item, index) => index === replaceIndex ? original : item) : current);
        else setMsgs(transcript);
        if (error.name !== 'AbortError') setErr(safeFrontendText((replaceIndex != null ? 'Image regeneration failed; the previous image is unchanged. ' : '') + error.message.slice(0, 350)));
      }
    } finally {
      reportTaskNotification(clientId, 'assistant', taskState);
      if (runId === sequence.current) { mediaBusyRef.current = false; setMediaBusy(false); mediaCtl.current = null; }
    }
  }

  function editImage(index, change) {
    if (busyRef.current || mediaBusyRef.current) return;
    const target = msgs[index];
    if (!target?.generatedImage || !target.imagePrompt) { setErr('That image can no longer be edited from this chat.'); return; }
    const next = [...msgs, { role: 'user', content: change }];
    runImage(editPrompt(target.imagePrompt, change), { next, action: 'edit', change });
  }

  async function regenerateImage(index) {
    if (busyRef.current || mediaBusyRef.current) return;
    const original = msgs[index];
    if (!original || original.role !== 'assistant' || !original.complete || !original.generatedImage) return;
    const prefix = msgs.slice(0, index);
    const userTurn = [...prefix].reverse().find((message) => message.role === 'user');
    const prompt = String(original.imagePrompt || userTurn?.content || '').replace(/^Create an image:\s*/i, '').trim();
    if (!prompt) { setErr('The original image prompt could not be recovered from this chat.'); return; }
    await runImage(prompt, { replaceIndex: index, original, action: 'regenerate' });
  }

  function stopChat() {
    sequence.current++;
    ctl.current?.abort(); mediaCtl.current?.abort();
    ctl.current = null; mediaCtl.current = null;
    busyRef.current = false; mediaBusyRef.current = false;
    setBusy(false); setMediaBusy(false); setErr(''); setInput('');
  }

  function clearChat() {
    stopChat();
    setMsgs([]);
    conversationId.current = '';
    autosave.adopt('', '');
  }

  function loadChat(record) {
    stopChat();
    const messages = serializeChatMessages(record?.messages || []).map((message) => ({ ...message, clientId: newId(), complete: true }));
    conversationId.current = record?.id || '';
    const stored = serializeChatMessages(messages);
    autosave.adopt(record?.id || '', stored.length ? JSON.stringify({ title: chatTitle(stored), messages: stored }) : '');
    setMsgs(messages);
  }

  function saveFeedback(id, value, feedback) {
    setMsgs((current) => current.map((message) => message.id === id ? { ...message, fb: value, feedback } : message));
  }

  function renderComposer() {
    return (
      <>
        {err && <p className="err" role="alert">{err}</p>}
        <Thumbs a={a} />
        <NotificationSetupBanner category="assistant" />
        <div className="compose compose-stack">
          <AnimatedTextarea ref={box} value={input} placeholder="Message SYNTH or describe an image" typingTexts={ASSISTANT_TEXT_PROMPTS} rows={1} aria-label="Message SYNTH"
            onChange={(event) => setInput(event.target.value)} onPaste={a.onPaste}
            onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); } }} />
          <div className="compose-toolbar">
            <div className="toolbar-cluster" role="group" aria-label="Message tools">
              <AttachButton a={a} />
            </div>
            <span className="toolbar-spacer" />
            <VoiceInput onText={(text) => setInput((value) => value ? `${value} ${text}` : text)} disabled={busy || mediaBusy} />
            {mediaBusy
              ? <button type="button" className="iconbtn compose-submit" onClick={() => mediaCtl.current?.abort()} aria-label="Stop image generation"><Stop /></button>
              : busy
                ? <button type="button" className="iconbtn compose-submit" onClick={() => ctl.current?.abort()} aria-label="Stop response"><Stop /></button>
                : <button type="button" className="iconbtn primary compose-submit" onClick={() => send()} aria-label="Send" disabled={!input.trim() && !a.images.length}><Up /></button>}
          </div>
        </div>
        <p className="tools"><span>Describe an image in plain words, or start with /image, and SYNTH creates it. Optional image and voice tools use connected services; account limits and charges may apply. Avoid personal or confidential data.</span>{msgs.length > 0 && autosave.status && <span className={'save-state' + (autosave.status === 'error' ? ' error' : '')} role="status" aria-live="polite">{autosave.status === 'saving' ? 'Saving chat…' : autosave.status === 'error' ? 'Chat not saved' : 'Chat saved'}</span>}{msgs.length > 0 && <button className="linkbtn" onClick={clearChat}>Clear chat</button>}</p>
      </>
    );
  }

  return (
    <section className={'chat' + (msgs.length === 0 ? ' chat-empty' : '')} {...a.dropProps}>
      {msgs.length === 0 ? (
        <div className="logwrap">
          <div className="log welcome-log" ref={follow.ref} onScroll={follow.onScroll}>
            <div className="welcome">
              <img className="welcome-logo" src="/logo.png" alt="SYNTH: think, build, evolve" />
              <h2>Ready when you are.</h2>
              <p className="welcome-copy">Ask a question, describe an image to create, or record a voice note.</p>
              <div className="welcome-composer">{renderComposer()}</div>
              <section className="welcome-starters" aria-labelledby="welcome-starters-title">
                <h3 id="welcome-starters-title">Try a starting point</h3>
                <div className="chips">{IDEAS.map((text) => <button type="button" key={text} className="chip" onClick={() => send(text)}>{text}</button>)}</div>
              </section>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="logwrap">
            <div className="log" ref={follow.ref} onScroll={follow.onScroll}>
              {msgs.map((message, index) => (
                <div key={message.clientId || index} className={'m ' + message.role}>
                  {message.role === 'assistant' && <img className="av" src="/logo-mark.png" alt="" />}
                  <div className={'bub' + (message.generatedImage || message.generatingImage ? ' img-bub' : '')} id={message.id ? 'response-' + message.id : undefined}>
                    {message.images?.map((src, imageIndex) => <img key={imageIndex} src={src} className="mimg" alt="Uploaded" />)}
                    {message.role === 'assistant' && message.tools?.length > 0 && <ToolRuns tools={message.tools} />}
                    {message.generatingImage && <ImageProgress prompt={message.imagePrompt || ''} action={message.imageAction || 'create'} />}
                    {message.generatedImage && <GeneratedImage src={message.generatedImage} prompt={message.imagePrompt || ''} edited={message.imageAction === 'edit'} disabled={busy || mediaBusy} onEdit={(change) => editImage(index, change)} />}
                    {message.generatingImage ? null : message.role === 'assistant' ? (message.content ? <Markdown text={message.content} /> : <span className="typing" role="status" aria-label="Thinking"><i /><i /><i /></span>) : message.content}
                    {message.role === 'assistant' && <SourcesDisclosure sources={message.tools?.filter((tool) => tool.sources?.length).flatMap((tool) => tool.sources || [])} />}
                    {message.regenerating && <p className="regen-progress" role="status"><span className="response-spinner" />Regenerating this response with the preceding conversation context…</p>}
                    {message.complete && !message.regenerating && <ResponseToolbar
                      key={message.clientId || message.id || index}
                      id={message.id}
                      response={message.content}
                      messageKey={message.clientId || message.id}
                      imageResponse={!!message.generatedImage}
                      showCopy={!message.generatedImage}
                      showShare={!message.generatedImage}
                      initialRating={message.fb}
                      initialFeedback={message.feedback}
                      onRegenerate={() => message.generatedImage ? regenerateImage(index) : regenerateResponse(index)}
                      disabled={busy || mediaBusy}
                      regenerating={message.regenerating}
                      regeneratedFrom={message.regeneratedFrom}
                      onFeedbackSaved={saveFeedback}
                    />}
                  </div>
                </div>
              ))}
            </div>
            {follow.away && <button className={'godown' + (busy ? ' live' : '')} onClick={() => follow.down()} aria-label="Scroll to latest message"><ArrowDown width="18" height="18" /></button>}
          </div>
          {renderComposer()}
        </>
      )}
    </section>
  );
}
