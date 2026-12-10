'use strict';

const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const COOKIE = 'ss_admin';
const AUDIENCE = 'secret-santa-admin';

const sha256 = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest();

/** Constant-time string comparison (hashing first makes lengths equal). */
function safeEqual(a, b) {
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

/** Changes whenever ADMIN_USERNAME or ADMIN_PASSWORD changes, so old sessions die. */
function credentialVersion(config) {
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${config.admin.username}\0${config.admin.password}`)
    .digest('base64url')
    .slice(0, 16);
}

function checkCredentials(config, username, password) {
  // Evaluate both so timing does not reveal which one was wrong.
  const userOk = safeEqual(username, config.admin.username);
  const passOk = safeEqual(password, config.admin.password);
  return userOk && passOk;
}

function cookieOptions(config) {
  return {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'strict',
    path: '/api',
    maxAge: config.sessionHours * 3600 * 1000,
  };
}

function signSession(config) {
  return jwt.sign({ sub: 'admin', cv: credentialVersion(config) }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: `${config.sessionHours}h`,
    audience: AUDIENCE,
  });
}

/** Server-side guard for every admin API route. */
function requireAdmin(config) {
  return (req, res, next) => {
    const raw = req.cookies?.[COOKIE];
    if (!raw) return res.status(401).json({ error: 'Please sign in' });
    try {
      const claims = jwt.verify(raw, config.jwtSecret, { algorithms: ['HS256'], audience: AUDIENCE });
      if (claims.sub !== 'admin' || claims.cv !== credentialVersion(config)) throw new Error('stale');
      next();
    } catch {
      res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    }
  };
}

module.exports = { COOKIE, checkCredentials, cookieOptions, signSession, requireAdmin };
