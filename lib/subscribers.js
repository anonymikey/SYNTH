// Email subscribers for outage notices and Dev updates. Stored in the same shared Redis (Upstash)
// as the rest of SYNTH, with the process-local fallback used by lib/db.js for local development.
import { createHash, createHmac } from 'node:crypto';
import { getTemp, putTemp, delTemp, listJSON, pushCapped, getTemps } from './db.js';

const INDEX = 'email:subs';
// An index of unsubscribe tombstones, so the admin list can show who left and when.
const LEFT_INDEX = 'email:left-list';
const MAX_SUBSCRIBERS = 5000;
const TEN_YEARS = 60 * 60 * 24 * 365 * 10;
export const TOPICS = ['updates', 'status'];

const normalize = (value) => String(value || '').trim().toLowerCase();
export const validEmail = (value) => {
  const email = normalize(value);
  return email.length >= 5 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) && !/\s/.test(email);
};
const keyFor = (email) => 'email:sub:' + createHash('sha256').update(normalize(email)).digest('hex').slice(0, 40);
// A tombstone for people who left the list, so an account sign-in never adds them back.
const leftKey = (email) => 'email:left:' + createHash('sha256').update(normalize(email)).digest('hex').slice(0, 40);

// A stable, non-guessable token per address so every message can carry a working unsubscribe link.
export function unsubscribeToken(email) {
  const secret = process.env.EMAIL_UNSUBSCRIBE_SECRET || process.env.ADMIN_PASSWORD || 'synth-email';
  return createHmac('sha256', secret).update(normalize(email)).digest('hex').slice(0, 40);
}

export async function subscribe(rawEmail, { topics = ['updates', 'status'], source = 'site' } = {}) {
  if (!validEmail(rawEmail)) return { ok: false, error: 'invalid_email' };
  const email = normalize(rawEmail);
  const key = keyFor(email);
  const existing = await getTemp(key);
  const requested = (Array.isArray(topics) ? topics : []).filter((topic) => TOPICS.includes(topic));
  const merged = TOPICS.filter((topic) => requested.includes(topic) || existing?.topics?.includes(topic));
  const record = {
    email,
    topics: merged.length ? merged : TOPICS.slice(),
    token: unsubscribeToken(email),
    createdAt: existing?.createdAt || Date.now(),
    updatedAt: Date.now(),
    source: existing?.source || source,
  };
  await putTemp(key, record, TEN_YEARS);
  if (!existing) await pushCapped(INDEX, key, MAX_SUBSCRIBERS);
  await putTemp('email:token:' + record.token, key, TEN_YEARS);
  // An explicit form signup clears an earlier unsubscribe.
  await delTemp(leftKey(email));
  return { ok: true, created: !existing, topics: record.topics, token: record.token };
}

// Every workspace account joins both lists once, without using the public forms. A person who
// unsubscribed stays out until they opt in again through a subscribe form. Never throws.
export async function subscribeAccount(rawEmail) {
  try {
    if (!validEmail(rawEmail)) return { ok: false, error: 'invalid_email' };
    const email = normalize(rawEmail);
    const key = keyFor(email);
    if (await getTemp(leftKey(email))) return { ok: true, created: false, changed: false, skipped: 'unsubscribed', topics: [] };
    const existing = await getTemp(key);
    if (existing) {
      // Respect an existing choice, including a topic list changed in Settings.
      return { ok: true, created: false, changed: false, topics: Array.isArray(existing.topics) ? existing.topics : [], token: existing.token };
    }
    const record = {
      email,
      topics: TOPICS.slice(),
      token: unsubscribeToken(email),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      source: 'account',
    };
    await putTemp(key, record, TEN_YEARS);
    await pushCapped(INDEX, key, MAX_SUBSCRIBERS);
    await putTemp('email:token:' + record.token, key, TEN_YEARS);
    return { ok: true, created: true, changed: false, topics: record.topics, token: record.token };
  } catch (error) {
    return { ok: false, error: String(error?.message || error).slice(0, 200) };
  }
}

export async function listSubscribers({ topic } = {}) {
  const keys = await listJSON(INDEX, MAX_SUBSCRIBERS);
  const unique = [...new Set(keys.filter((key) => typeof key === 'string' && key.startsWith('email:sub:')))];
  const records = [];
  for (let i = 0; i < unique.length; i += 150) {
    const values = await getTemps(unique.slice(i, i + 150));
    // A record with no topics stays stored for Settings, but it is not a subscriber.
    for (const value of values) if (value && validEmail(value.email) && value.topics?.length) records.push(value);
  }
  const filtered = topic ? records.filter((record) => record.topics?.includes(topic)) : records;
  return filtered.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

// Admin audience view: every stored account email, including people who turned mail off in
// Settings or unsubscribed through a link, with the time they opted out.
export async function listAccountEmailStatuses() {
  const keys = await listJSON(INDEX, MAX_SUBSCRIBERS);
  const unique = [...new Set(keys.filter((key) => typeof key === 'string' && key.startsWith('email:sub:')))];
  const rows = [];
  const seen = new Set();
  for (let i = 0; i < unique.length; i += 150) {
    const values = await getTemps(unique.slice(i, i + 150));
    for (const value of values) {
      if (!value || !validEmail(value.email)) continue;
      const email = normalize(value.email);
      if (seen.has(email)) continue;
      seen.add(email);
      const topics = (Array.isArray(value.topics) ? value.topics : []).filter((topic) => TOPICS.includes(topic));
      const joined = value.createdAt || null;
      const changed = value.updatedAt || joined;
      rows.push({
        email,
        topics,
        updates: topics.includes('updates'),
        status: topics.includes('status'),
        source: value.source || 'site',
        createdAt: joined,
        updatedAt: changed,
        optedOutAt: topics.length ? null : changed,
        state: topics.length ? 'subscribed' : 'off',
      });
    }
  }
  const leftKeys = await listJSON(LEFT_INDEX, MAX_SUBSCRIBERS);
  const uniqueLeft = [...new Set(leftKeys.filter((key) => typeof key === 'string' && key.startsWith('email:left:')))];
  for (let i = 0; i < uniqueLeft.length; i += 150) {
    const values = await getTemps(uniqueLeft.slice(i, i + 150));
    for (const value of values) {
      if (!value || !validEmail(value.email)) continue;
      const email = normalize(value.email);
      if (seen.has(email)) continue;
      seen.add(email);
      const at = value.at || null;
      rows.push({
        email,
        topics: [],
        updates: false,
        status: false,
        source: 'unsubscribe',
        createdAt: null,
        updatedAt: at,
        optedOutAt: at,
        state: 'unsubscribed',
      });
    }
  }
  return rows.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

// Settings reads the current choice for the signed-in account.
export async function readAccountTopics(rawEmail) {
  try {
    if (!validEmail(rawEmail)) return { ok: false, error: 'invalid_email' };
    const existing = await getTemp(keyFor(normalize(rawEmail)));
    const topics = Array.isArray(existing?.topics) ? existing.topics.filter((topic) => TOPICS.includes(topic)) : [];
    return { ok: true, topics, updates: topics.includes('updates'), status: topics.includes('status') };
  } catch (error) {
    return { ok: false, error: String(error?.message || error).slice(0, 200) };
  }
}

// Settings saves the choice for the signed-in account. Turning both off keeps the record with
// no topics, so mail stops and the next sign-in does not switch anything back on.
export async function setAccountTopics(rawEmail, topics = []) {
  try {
    if (!validEmail(rawEmail)) return { ok: false, error: 'invalid_email' };
    const email = normalize(rawEmail);
    const wanted = TOPICS.filter((topic) => Array.isArray(topics) && topics.includes(topic));
    const key = keyFor(email);
    const existing = await getTemp(key);
    if (!wanted.length && !existing) return { ok: true, topics: [], updates: false, status: false };
    const record = {
      email,
      topics: wanted,
      token: existing?.token || unsubscribeToken(email),
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now(),
      source: existing?.source || 'account',
    };
    await putTemp(key, record, TEN_YEARS);
    if (!existing) await pushCapped(INDEX, key, MAX_SUBSCRIBERS);
    await putTemp('email:token:' + record.token, key, TEN_YEARS);
    // Turning mail on in Settings is an explicit opt-in, so it clears an earlier unsubscribe.
    if (wanted.length) await delTemp(leftKey(email));
    return { ok: true, topics: record.topics, updates: record.topics.includes('updates'), status: record.topics.includes('status') };
  } catch (error) {
    return { ok: false, error: String(error?.message || error).slice(0, 200) };
  }
}

export async function unsubscribe(token) {
  const value = String(token || '').trim();
  if (!/^[a-f0-9]{20,64}$/i.test(value)) return { ok: false, error: 'invalid_token' };
  const key = await getTemp('email:token:' + value);
  if (typeof key !== 'string' || !key.startsWith('email:sub:')) return { ok: false, error: 'unknown_token' };
  const record = await getTemp(key);
  await delTemp(key);
  await delTemp('email:token:' + value);
  if (record?.email) {
    // Keep the address in the tombstone so the admin list can show who left and when.
    await putTemp(leftKey(record.email), { at: Date.now(), email: normalize(record.email) }, TEN_YEARS);
    await pushCapped(LEFT_INDEX, leftKey(record.email), MAX_SUBSCRIBERS);
  }
  return { ok: true, email: record?.email || null };
}
