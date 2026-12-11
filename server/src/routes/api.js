'use strict';

const express = require('express');
const { z } = require('zod');
const { rateLimit } = require('express-rate-limit');
const { SantaUser } = require('../models/SantaUser');
const { revealFor } = require('../services/assign');
const { clueFor } = require('../services/clue');
const { getSettings, updateSettings } = require('../models/Setting');
const adminUsers = require('../services/adminUsers');
const { COOKIE, safeEqual, checkCredentials, cookieOptions, signSession, requireAdmin } = require('../middleware/auth');

const OBJECT_ID = /^[0-9a-fA-F]{24}$/; // Types.ObjectId.isValid() also accepts any 12-char string.

const loginBody = z.object({
  username: z.string().max(200),
  password: z.string().max(200),
});
const newUserBody = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100, 'Name is too long'),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address')),
  funnyTitle: z.string().trim().max(100, 'Funny title is too long').optional(),
  guessQuote: z.string().trim().max(500, 'Quote is too long').optional(),
});
/** Admin-facing shape of one person (never sent by the public reveal API). */
const userView = (u) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  funnyTitle: u.funnyTitle ?? null,
  guessQuote: u.guessQuote ?? null,
});
/** "Asha Rao" -> "Asha": the reveal greets people by first name only. */
const firstName = (full) => (full ? String(full).trim().split(/\s+/)[0] : null);
const revealBody = z.object({ code: z.string().trim().max(100) });
const editUserBody = z
  .object({
    name: newUserBody.shape.name.optional(),
    email: newUserBody.shape.email.optional(),
    funnyTitle: newUserBody.shape.funnyTitle,
    guessQuote: newUserBody.shape.guessQuote,
  })
  .refine((b) => Object.values(b).some((v) => v !== undefined), { message: 'Nothing to change' });
const santaKeyBody = z.object({
  santaKey: z.union([z.string().regex(OBJECT_ID, 'Pick a valid person'), z.null()]),
  password: z.string().max(200),
});

/**
 * storeFor(prefix) may return a shared store (MongoDB on Vercel); undefined
 * means express-rate-limit's in-memory store (one long-running server).
 */
function makeLimiter(storeFor) {
  return function limiter(name, limit, message, countOnly) {
    return rateLimit({
      store: storeFor ? storeFor(`${name}:`) : undefined,
      windowMs: 15 * 60 * 1000,
      limit,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      skipSuccessfulRequests: true,
      ...(countOnly ? { requestWasSuccessful: (_req, res) => !countOnly.includes(res.statusCode) } : {}),
      message: { error: message },
    });
  };
}

/** Parse req.body with zod; on failure reply 400 with the first message. */
function parse(schema, req, res) {
  const r = schema.safeParse(req.body ?? {});
  if (!r.success) {
    res.status(400).json({ error: r.error.issues[0]?.message || 'Invalid input' });
    return null;
  }
  return r.data;
}

function apiRoutes(config, { storeFor } = {}) {
  const limiter = makeLimiter(storeFor);
  const router = express.Router();

  router.get('/health', (req, res) => res.json({ ok: true }));

  // ---- Auth ----------------------------------------------------------------
  // Per-IP limit, plus a global cap on failed sign-ins that cannot be dodged by
  // spoofing X-Forwarded-For (e.g. calling the API host directly).
  const loginGlobal = rateLimit({
    store: storeFor ? storeFor('login-all:') : undefined,
    windowMs: 15 * 60 * 1000,
    limit: 30,
    skipSuccessfulRequests: true,
    keyGenerator: () => 'all-clients',
    standardHeaders: false,
    legacyHeaders: false,
    message: { error: 'Sign-in is paused for a few minutes after too many failed attempts. Try again later.' },
  });
  router.post('/auth/login', loginGlobal, limiter('login', 10, 'Too many sign-in attempts. Try again in 15 minutes.'), (req, res) => {
    const body = parse(loginBody, req, res);
    if (!body) return;
    const admin = checkCredentials(config, body.username.trim(), body.password);
    if (!admin) return res.status(401).json({ error: 'Wrong username or password' });
    res.cookie(COOKIE, signSession(config, admin), cookieOptions(config));
    res.json({ username: admin.username });
  });

  router.post('/auth/logout', (req, res) => {
    const { maxAge, ...opts } = cookieOptions(config); // eslint-disable-line no-unused-vars
    res.clearCookie(COOKIE, opts);
    res.status(204).end();
  });

  router.get('/auth/me', requireAdmin(config), (req, res) => res.json({ username: req.admin.username }));

  // ---- Admin (server-side protected) ---------------------------------------
  const admin = express.Router();
  admin.use(requireAdmin(config));

  admin.get('/settings', async (req, res) => res.json(await getSettings()));
  admin.put('/settings', async (req, res) => {
    const body = parse(z.object({ showQuoteClue: z.boolean() }), req, res);
    if (!body) return;
    res.json(await updateSettings(body));
  });

  // Admins see who gifts whom; the public reveal API never exposes this.
  admin.get('/users', async (req, res) => {
    const users = await SantaUser.find({}, { name: 1, email: 1, santaKey: 1, funnyTitle: 1, guessQuote: 1 }).sort({ name: 1 }).lean();
    const nameById = new Map(users.map((u) => [String(u._id), u.name]));
    res.json(
      users.map((u) => {
        const santaKey = u.santaKey ? String(u.santaKey) : null;
        return {
          id: String(u._id),
          name: u.name,
          email: u.email,
          funnyTitle: u.funnyTitle ?? null,
          guessQuote: u.guessQuote ?? null,
          santaKey,
          gifteeName: santaKey ? (nameById.get(santaKey) ?? null) : null,
        };
      })
    );
  });

  admin.post('/users', async (req, res) => {
    const body = parse(newUserBody, req, res);
    if (!body) return;
    try {
      const u = await SantaUser.create(body);
      res.status(201).json(userView(u));
    } catch (err) {
      if (err && err.code === 11000) return res.status(409).json({ error: 'Someone with that email is already registered.' });
      throw err;
    }
  });

  /** 404 unless :id is a well-formed ObjectId (Mongoose would throw a CastError). */
  const validId = (req, res, next) => (OBJECT_ID.test(req.params.id) ? next() : res.status(404).json({ error: 'That person no longer exists.' }));

  admin.patch('/users/:id', validId, async (req, res) => {
    const body = parse(editUserBody, req, res);
    if (!body) return;
    const u = await adminUsers.updateUser(req.params.id, body);
    res.json(userView(u));
  });

  admin.delete('/users/:id', validId, async (req, res) => {
    res.json(await adminUsers.deleteUser(req.params.id));
  });

  // Only wrong passwords (403) count; refused changes (409 taken, 400 self) do not.
  const keyLimiter = limiter('santakey', 10, 'Too many wrong santaKey passwords. Try again in 15 minutes.', [403]);
  /** Every santaKey change needs SANTAKEY_PASSWORD on top of the admin session. */
  const checkKeyPassword = (req, res) => {
    if (!config.santaKeyPassword) {
      res.status(403).json({ error: 'Changing santaKeys is turned off. Set SANTAKEY_PASSWORD in the server .env to enable it.' });
      return false;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!safeEqual(password, config.santaKeyPassword)) {
      res.status(403).json({ error: 'Wrong santaKey password.' });
      return false;
    }
    return true;
  };

  admin.put('/users/:id/santa-key', validId, keyLimiter, async (req, res) => {
    const body = parse(santaKeyBody, req, res);
    if (!body || !checkKeyPassword(req, res)) return;
    res.json(await adminUsers.changeSantaKey(req.params.id, body.santaKey));
  });

  /** Typed confirmation so a stray click or replayed request cannot wipe the list. */
  const DELETE_ALL_PHRASE = 'DELETE ALL';
  admin.post('/users/delete-all', keyLimiter, async (req, res) => {
    const body = parse(z.object({ password: z.string().max(200), confirm: z.string().max(50) }), req, res);
    if (!body || !checkKeyPassword(req, res)) return;
    if (body.confirm !== DELETE_ALL_PHRASE) {
      return res.status(400).json({ error: `Type ${DELETE_ALL_PHRASE} to confirm.` });
    }
    res.json(await adminUsers.deleteAllUsers());
  });

  admin.post('/santa-keys/reset', keyLimiter, async (req, res) => {
    const body = parse(z.object({ password: z.string().max(200) }), req, res);
    if (!body || !checkKeyPassword(req, res)) return;
    res.json(await adminUsers.resetAllSantaKeys());
  });

  router.use('/admin', admin);

  // ---- Public reveal -------------------------------------------------------
  router.post('/reveal', limiter('reveal', 30, 'Too many attempts. Please wait a few minutes and try again.'), async (req, res) => {
    const body = parse(revealBody, req, res);
    if (!body) return;
    const notFound = () =>
      res.status(404).json({ error: "We couldn't find that secret code. Check it and try again.", code: 'unknown_code' });
    if (!OBJECT_ID.test(body.code)) return notFound();
    try {
      const code = body.code.toLowerCase();
      const name = await revealFor(code);
      const me = await SantaUser.findById(code, { _id: 0, name: 1 }).lean();
      // Only your own first name, your giftee's name and a clue about your own
      // Santa (funny title, plus the quote when the admin allows it) leave the server.
      res.json({ you: firstName(me && me.name), name, clue: await clueFor(code) });
    } catch (err) {
      if (err && err.code === 'unknown_code') return notFound();
      throw err;
    }
  });

  return router;
}

module.exports = { apiRoutes };
