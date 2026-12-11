// Sign-in tokens for connections are encrypted at rest with a server-side key.
// A token never leaves this module in plain text: the browser and the model get metadata only,
// and no log line in SYNTH writes a token.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const TOKEN_KEY_ENV = 'SYNTH_TOKEN_KEY';
const PREFIX = 'v1';

export function vaultSecret(explicit) {
  const value = explicit === undefined ? process.env[TOKEN_KEY_ENV] : explicit;
  const text = String(value || '').trim();
  return text.length >= 16 ? text : '';
}

export function tokensReady(explicit) {
  return Boolean(vaultSecret(explicit));
}

function keyFor(explicit) {
  const secret = vaultSecret(explicit);
  if (!secret) return null;
  return createHash('sha256').update(`synth-connection-token\0${secret}`).digest();
}

// Returns a sealed string: v1.iv.tag.ciphertext, base64url. Null when no key is configured.
export function sealToken(token, { secret } = {}) {
  const key = keyFor(secret);
  const value = String(token || '');
  if (!key || !value) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [PREFIX, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

// Returns the token, or null when the key is missing or the sealed value was changed.
export function openToken(sealed, { secret } = {}) {
  const key = keyFor(secret);
  const parts = String(sealed || '').split('.');
  if (!key || parts.length !== 4 || parts[0] !== PREFIX) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(parts[1], 'base64url'));
    decipher.setAuthTag(Buffer.from(parts[2], 'base64url'));
    const value = Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64url')), decipher.final()]).toString('utf8');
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
