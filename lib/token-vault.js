// Sign-in tokens for connections are encrypted at rest with a server-side key.
// A token never leaves this module in plain text: the browser and the model get metadata only,
// and no log line in SYNTH writes a token.
//
// Rules:
// - SYNTH_TOKEN_KEY must be 32 random bytes, written as 64 hex characters or as base64/base64url
//   (43 or 44 characters). A shorter or malformed key is refused, so a weak key cannot be used.
// - A record is AES-256-GCM with a fresh random IV for every seal. The user id and the connection id
//   are bound into the record as associated data, so a record copied to another user or another
//   connection fails to open.
// - The sealed value starts with a key id, so a replaced key fails closed instead of returning garbage.
//
// Key rotation:
// 1. Make a new key: `openssl rand -hex 32`. Set it as SYNTH_TOKEN_KEY.
// 2. Move the old key to SYNTH_TOKEN_KEY_PREVIOUS. Restart the server.
// 3. Records sealed with the old key still open (the previous key is used for reading only).
//    Every new sign-in is sealed with the new key.
// 4. Ask each user to disconnect and connect again, or wait until their sign-in expires.
// 5. Remove SYNTH_TOKEN_KEY_PREVIOUS when no record uses the old key. Records from the removed key
//    then fail closed and the user must connect again.
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const TOKEN_KEY_ENV = 'SYNTH_TOKEN_KEY';
export const TOKEN_KEY_PREVIOUS_ENV = 'SYNTH_TOKEN_KEY_PREVIOUS';
const PREFIX = 'v2';
const KEY_BYTES = 32;
const AAD_LABEL = 'synth-connection-token-v2';

// Reads one key. Only exactly 32 bytes are accepted, in one of the three common writings.
export function parseTokenKey(value) {
  const text = String(value ?? '').trim();
  if (!text) return { ok: false, reason: 'missing', error: `No token key is set. Set ${TOKEN_KEY_ENV} to 32 random bytes as hex or base64.` };
  let bytes = null;
  if (/^[0-9a-fA-F]{64}$/.test(text)) bytes = Buffer.from(text, 'hex');
  else if (/^[A-Za-z0-9+/]{43}=?$/.test(text)) bytes = Buffer.from(text, 'base64');
  else if (/^[A-Za-z0-9_-]{43}$/.test(text)) bytes = Buffer.from(text, 'base64url');
  if (!bytes || bytes.length !== KEY_BYTES) {
    return { ok: false, reason: 'weak', error: `The token key is too weak. Set ${TOKEN_KEY_ENV} to 32 random bytes as 64 hex characters or as base64.` };
  }
  return { ok: true, key: bytes, kid: createHash('sha256').update(bytes).digest('hex').slice(0, 8) };
}

export function vaultSecret(explicit) {
  const value = explicit === undefined ? process.env[TOKEN_KEY_ENV] : explicit;
  const parsed = parseTokenKey(value);
  return parsed.ok ? String(value).trim() : '';
}

export function tokensReady(explicit) {
  return Boolean(vaultSecret(explicit));
}

function keyFor(explicit) {
  const parsed = parseTokenKey(explicit === undefined ? process.env[TOKEN_KEY_ENV] : explicit);
  return parsed.ok ? { key: parsed.key, kid: parsed.kid } : null;
}

function previousKey() {
  const parsed = parseTokenKey(process.env[TOKEN_KEY_PREVIOUS_ENV]);
  return parsed.ok ? { key: parsed.key, kid: parsed.kid } : null;
}

// The user id and the connection id are part of the record, so a moved record cannot be opened.
const aadFor = (userId, connectionId) => Buffer.from(`${AAD_LABEL}\0${String(userId ?? '')}\0${String(connectionId ?? '')}`, 'utf8');

// Returns a sealed string: v2.<key id>.<iv>.<tag>.<ciphertext>, base64url. Null when no valid key is set.
export function sealToken(token, { secret, userId = '', connectionId = '' } = {}) {
  const chosen = keyFor(secret);
  const value = String(token || '');
  if (!chosen || !value) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', chosen.key, iv);
  cipher.setAAD(aadFor(userId, connectionId));
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [PREFIX, chosen.kid, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

// Returns the token, or null when the key is missing, the key is not the one that sealed the record,
// the record was moved to another user or connection, or the sealed value was changed.
export function openToken(sealed, { secret, previousSecret, userId = '', connectionId = '' } = {}) {
  const parts = String(sealed || '').split('.');
  if (parts.length !== 5 || parts[0] !== PREFIX) return null;
  const kid = parts[1];
  if (!/^[0-9a-f]{8}$/.test(kid)) return null;
  const current = keyFor(secret);
  const previous = previousSecret === undefined ? previousKey() : keyFor(previousSecret);
  const chosen = [current, previous].filter(Boolean).find((entry) => {
    if (entry.kid.length !== kid.length) return false;
    return timingSafeEqual(Buffer.from(entry.kid), Buffer.from(kid));
  });
  if (!chosen) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', chosen.key, Buffer.from(parts[2], 'base64url'));
    decipher.setAAD(aadFor(userId, connectionId));
    decipher.setAuthTag(Buffer.from(parts[3], 'base64url'));
    const value = Buffer.concat([decipher.update(Buffer.from(parts[4], 'base64url')), decipher.final()]).toString('utf8');
    return value || null;
  } catch {
    return null;
  }
}

// A short, stable name for the audit log. It is not reversible and holds no secret.
export function userRef(userId) {
  return `user-${createHash('sha256').update(String(userId || 'unknown')).digest('hex').slice(0, 8)}`;
}

// Last line of defence for a log or an error message.
export function redactTokenText(text, secrets = []) {
  let value = String(text ?? '');
  for (const secret of secrets) {
    const item = String(secret || '');
    if (item.length >= 8) value = value.split(item).join('[token]');
  }
  return value.replace(/(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '[token]').slice(0, 500);
}
