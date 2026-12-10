'use strict';

const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { Participant, Assignment } = require('../models');
const { hashToken, isWellFormedToken } = require('../lib/tokens');
const { getEvent } = require('../services/eventService');

/**
 * Public participant API. Every response has the same shape and takes at
 * least MIN_RESPONSE_MS, whether the token is valid, unknown or malformed,
 * so responses don't reveal anything about which tokens exist.
 */
const MIN_RESPONSE_MS = 350;

function firstName(full) {
  return String(full).trim().split(/\s+/)[0];
}

function participantRoutes(config) {
  const router = express.Router();

  router.use(
    rateLimit({
      windowMs: 60 * 1000,
      limit: 30,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { status: 'invalid', firstName: null, receiverName: null, event: null },
    })
  );

  /** GET: greeting + event details, no match. Safe for link previews. */
  router.get('/:token', (req, res) => respond(req, res, false));
  /** POST: "Unwrap my match" — returns the receiver and records the view. */
  router.post('/:token/reveal', (req, res) => respond(req, res, true));

  async function respond(req, res, reveal) {
    const started = Date.now();
    let body;
    let status = 200;
    try {
      body = await lookup(req.params.token, reveal);
    } catch (err) {
      // Infrastructure failure (e.g. DB down): independent of the token, so it reveals nothing.
      console.error('[participant]', err && err.message);
      status = 503;
      body = { status: 'error', firstName: null, receiverName: null, event: null };
    }
    const wait = MIN_RESPONSE_MS - (Date.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    res.status(status).json(body);
  }

  async function lookup(token, reveal) {
    const invalid = { status: 'invalid', firstName: null, receiverName: null, event: null };
    // Always hash and query, even for malformed tokens, to keep work similar.
    const hash = hashToken(isWellFormedToken(token) ? token : 'x'.repeat(32), config.tokenKeys.hmacKey);
    const me = await Participant.findOne({ tokenHash: hash }, 'name event').lean();
    if (!me || !isWellFormedToken(token)) return invalid;

    const event = await getEvent();
    if (String(event._id) !== String(me.event)) return invalid;
    const eventInfo = {
      name: event.name,
      budget: event.budget,
      exchangeDate: event.exchangeDate,
      message: event.message,
    };
    const base = { firstName: firstName(me.name), receiverName: null, event: eventInfo };

    const mine = event.drawn ? await Assignment.findOne({ event: event._id, giver: me._id }, 'receiver').lean() : null;
    if (!mine) return { status: 'pending', ...base };
    if (!reveal) return { status: 'ready', ...base };

    const receiver = await Participant.findById(mine.receiver, 'name').lean();
    if (!receiver) return { status: 'pending', ...base };

    const now = new Date();
    await Participant.updateOne({ _id: me._id, firstViewedAt: null }, { $set: { firstViewedAt: now } });
    await Participant.updateOne({ _id: me._id }, { $set: { lastViewedAt: now }, $inc: { viewCount: 1 } });
    return { status: 'ready', ...base, receiverName: receiver.name };
  }

  return router;
}

module.exports = { participantRoutes, MIN_RESPONSE_MS };
