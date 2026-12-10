'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const { Admin } = require('../models');
const { validate } = require('../middleware/validate');
const { COOKIE, cookieOptions, signSession, requireAdmin } = require('../middleware/auth');
const schemas = require('../lib/schemas');

const { BCRYPT_ROUNDS } = require('../services/adminService');

// A real bcrypt hash used to keep timing equal when the username is wrong.
const DUMMY_HASH = bcrypt.hashSync('not-the-password', BCRYPT_ROUNDS);

function authRoutes(config) {
  const router = express.Router();

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { error: 'Too many login attempts. Try again in 15 minutes.' },
  });

  router.post('/login', loginLimiter, validate(schemas.login), async (req, res) => {
    const { username, password } = req.body;
    const admin = await Admin.findOne({ username: String(username) });
    const ok = await bcrypt.compare(password, admin ? admin.passwordHash : DUMMY_HASH);
    if (!admin || !ok) return res.status(401).json({ error: 'Wrong username or password' });
    res.cookie(COOKIE, signSession(config, admin), cookieOptions(config));
    res.json({ username: admin.username });
  });

  router.post('/logout', (req, res) => {
    const { maxAge, ...opts } = cookieOptions(config); // eslint-disable-line no-unused-vars
    res.clearCookie(COOKIE, opts);
    res.status(204).end();
  });

  router.get('/me', requireAdmin(config), (req, res) => {
    res.json({ username: req.admin.username });
  });

  return router;
}

module.exports = { authRoutes };
