'use strict';

const jwt = require('jsonwebtoken');
const { Admin } = require('../models');

const COOKIE = 'ss_admin';

function cookieOptions(config) {
  return {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'strict',
    path: '/api',
    maxAge: config.sessionHours * 3600 * 1000,
  };
}

function signSession(config, admin) {
  return jwt.sign({ sub: String(admin._id), sv: admin.sessionVersion }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: `${config.sessionHours}h`,
    audience: 'secret-santa-admin',
  });
}

function requireAdmin(config) {
  return async (req, res, next) => {
    try {
      const raw = req.cookies?.[COOKIE];
      if (!raw) return res.status(401).json({ error: 'Not signed in' });
      const claims = jwt.verify(raw, config.jwtSecret, { algorithms: ['HS256'], audience: 'secret-santa-admin' });
      const admin = await Admin.findById(claims.sub).lean();
      if (!admin || admin.sessionVersion !== claims.sv) return res.status(401).json({ error: 'Session expired' });
      req.admin = { id: String(admin._id), username: admin.username };
      next();
    } catch {
      res.status(401).json({ error: 'Session expired' });
    }
  };
}

module.exports = { COOKIE, cookieOptions, signSession, requireAdmin };
