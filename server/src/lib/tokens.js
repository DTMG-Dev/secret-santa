'use strict';

/**
 * Personal-link tokens.
 *
 * - Raw token: 24 random bytes (192 bits) encoded as base64url -> 32 URL-safe chars.
 * - Lookup:  HMAC-SHA256(TOKEN_HMAC_KEY, token), hex. Stored with a unique index.
 *   A database dump alone cannot be used to find or forge a valid link.
 * - Display: AES-256-GCM(TOKEN_ENC_KEY, token) so the organiser can see and
 *   export links at any time. Without the key the ciphertext is useless.
 */

const crypto = require('node:crypto');

const TOKEN_BYTES = 24;
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

function generateToken() {
  return crypto.randomBytes(TOKEN_BYTES).toString('base64url');
}

function isWellFormedToken(t) {
  return typeof t === 'string' && TOKEN_RE.test(t);
}

function hashToken(token, hmacKey) {
  return crypto.createHmac('sha256', hmacKey).update(token, 'utf8').digest('hex');
}

/** @returns {string} "iv.tag.ciphertext" (each base64url) */
function encryptToken(token, encKey) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encKey, iv);
  const ct = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ct].map((b) => b.toString('base64url')).join('.');
}

function decryptToken(blob, encKey) {
  const [iv, tag, ct] = String(blob).split('.').map((s) => Buffer.from(s, 'base64url'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', encKey, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

/** Build everything we persist for a new token. Returns the raw token too. */
function issueToken(keys) {
  const token = generateToken();
  return {
    token,
    tokenHash: hashToken(token, keys.hmacKey),
    tokenEnc: encryptToken(token, keys.encKey),
  };
}

module.exports = {
  generateToken,
  isWellFormedToken,
  hashToken,
  encryptToken,
  decryptToken,
  issueToken,
};
