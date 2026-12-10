'use strict';

const crypto = require('node:crypto');
const t = require('../src/lib/tokens');

const keys = { hmacKey: crypto.randomBytes(32), encKey: crypto.randomBytes(32) };

describe('tokens', () => {
  test('are URL-safe and at least 128 bits', () => {
    const tok = t.generateToken();
    expect(tok).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(Buffer.from(tok, 'base64url').length * 8).toBeGreaterThanOrEqual(128);
    expect(t.isWellFormedToken(tok)).toBe(true);
    expect(t.isWellFormedToken('../etc/passwd')).toBe(false);
  });

  test('are unique', () => {
    const set = new Set(Array.from({ length: 1000 }, t.generateToken));
    expect(set.size).toBe(1000);
  });

  test('hash is deterministic and keyed', () => {
    const tok = t.generateToken();
    expect(t.hashToken(tok, keys.hmacKey)).toBe(t.hashToken(tok, keys.hmacKey));
    expect(t.hashToken(tok, keys.hmacKey)).not.toBe(t.hashToken(tok, crypto.randomBytes(32)));
    expect(t.hashToken(tok, keys.hmacKey)).not.toContain(tok);
  });

  test('encryption round-trips and is tamper-evident', () => {
    const { token, tokenEnc, tokenHash } = t.issueToken(keys);
    expect(tokenEnc).not.toContain(token);
    expect(t.decryptToken(tokenEnc, keys.encKey)).toBe(token);
    expect(tokenHash).toBe(t.hashToken(token, keys.hmacKey));
    const [iv, tag, ct] = tokenEnc.split('.');
    const bad = [iv, tag, Buffer.from('x' + ct).toString('base64url')].join('.');
    expect(() => t.decryptToken(bad, keys.encKey)).toThrow();
    expect(() => t.decryptToken(tokenEnc, crypto.randomBytes(32))).toThrow();
  });
});
