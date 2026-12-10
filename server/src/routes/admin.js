'use strict';

const express = require('express');
const { Participant, Rule } = require('../models');
const { validate } = require('../middleware/validate');
const { requireAdmin } = require('../middleware/auth');
const schemas = require('../lib/schemas');
const { badRequest, conflict, notFound } = require('../lib/http');
const { toCsv, parseParticipantsCsv, parseNameLines } = require('../lib/csv');
const { getEvent } = require('../services/eventService');
const participants = require('../services/participantService');
const drawService = require('../services/drawService');

function eventDto(ev, counts = {}) {
  return {
    id: String(ev._id),
    name: ev.name,
    budget: ev.budget,
    exchangeDate: ev.exchangeDate,
    message: ev.message,
    options: { noMutual: ev.options.noMutual, avoidSameTeam: ev.options.avoidSameTeam },
    drawn: ev.drawn,
    drawLocked: ev.drawLocked,
    drawStale: ev.drawStale,
    lastDrawAt: ev.lastDrawAt,
    drawLog: ev.drawLog,
    ...counts,
  };
}

/** Rule changes after a draw: blocked while locked, otherwise mark stale. */
async function onRulesChanged(ev) {
  if (ev.drawLocked) throw conflict('The draw is locked. Unlock it before changing rules.');
  if (ev.drawn) {
    ev.drawStale = true;
    await ev.save();
  }
}

function adminRoutes(config) {
  const router = express.Router();
  const keys = config.tokenKeys;
  router.use(requireAdmin(config));

  // Load the single event for every request.
  router.use(async (req, res, next) => {
    req.event = await getEvent();
    next();
  });

  // ---- Event ------------------------------------------------------------
  router.get('/event', async (req, res) => {
    const [participantCount, viewedCount] = await Promise.all([
      Participant.countDocuments({ event: req.event._id }),
      Participant.countDocuments({ event: req.event._id, firstViewedAt: { $ne: null } }),
    ]);
    res.json(eventDto(req.event, { participantCount, viewedCount }));
  });

  router.put('/event', validate(schemas.eventUpdate), async (req, res) => {
    const patch = { ...req.body };
    if ('exchangeDate' in patch) patch.exchangeDate = patch.exchangeDate ? new Date(patch.exchangeDate) : null;
    Object.assign(req.event, patch);
    await req.event.save();
    res.json(eventDto(req.event));
  });

  router.put('/event/options', validate(schemas.options), async (req, res) => {
    const ev = req.event;
    const changed = Object.entries(req.body).some(([k, v]) => ev.options[k] !== v);
    if (changed) await onRulesChanged(ev);
    Object.assign(ev.options, req.body);
    await ev.save();
    res.json(eventDto(ev));
  });

  // ---- Participants -----------------------------------------------------
  router.get('/participants', async (req, res) => {
    res.json(await participants.listWithLinks(req.event, { keys, appOrigin: config.appOrigin }));
  });

  router.post('/participants', validate(schemas.participantCreate), async (req, res) => {
    const r = await participants.createMany(req.event, [req.body], keys);
    if (!r.added) throw conflict(`${req.body.name} is already on the list.`);
    res.status(201).json(r);
  });

  router.post('/participants/bulk', validate(schemas.bulk), async (req, res) => {
    let rows;
    try {
      rows = req.body.format === 'csv' ? parseParticipantsCsv(req.body.text) : parseNameLines(req.body.text);
    } catch {
      throw badRequest('Could not read that CSV. Expected columns: name,email,team');
    }
    const errors = [];
    const valid = [];
    rows.forEach((row, i) => {
      const parsed = schemas.participantCreate.safeParse(row);
      if (parsed.success) valid.push(parsed.data);
      else errors.push(`Row ${i + 1} (${row.name || 'no name'}): ${parsed.error.issues[0].message}`);
    });
    if (errors.length) throw badRequest('Some rows are invalid; nothing was added.', { errors: errors.slice(0, 20) });
    if (!valid.length) throw badRequest('No names found.');
    res.status(201).json(await participants.createMany(req.event, valid, keys));
  });

  router.patch('/participants/:id', validate(schemas.idParam, 'params'), validate(schemas.participantUpdate), async (req, res) => {
    const p = await participants.update(req.event, req.params.id, req.body);
    res.json({ id: String(p._id), name: p.name, email: p.email, team: p.team });
  });

  router.delete('/participants/:id', validate(schemas.idParam, 'params'), async (req, res) => {
    await participants.remove(req.event, req.params.id);
    res.status(204).end();
  });

  router.post('/participants/:id/regenerate-link', validate(schemas.idParam, 'params'), async (req, res) => {
    const token = await participants.regenerateToken(req.event, req.params.id, keys);
    res.json({ link: participants.linkFor(config.appOrigin, token) });
  });

  router.get('/links.csv', async (req, res) => {
    const list = await participants.listWithLinks(req.event, { keys, appOrigin: config.appOrigin });
    const csv = toCsv(
      ['name', 'email', 'team', 'link'],
      list.map((p) => [p.name, p.email, p.team, p.link])
    );
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="secret-santa-links.csv"');
    res.send(csv);
  });

  // ---- Rules ------------------------------------------------------------
  router.get('/rules', async (req, res) => {
    const rules = await Rule.find({ event: req.event._id }).sort({ createdAt: 1 }).lean();
    res.json(rules.map((r) => ({ id: String(r._id), type: r.type, giver: String(r.giver), receiver: String(r.receiver), twoWay: r.type === 'exclusion' && r.twoWay })));
  });

  router.post('/rules', validate(schemas.rule), async (req, res) => {
    const ev = req.event;
    const { type, giver, receiver } = req.body;
    const twoWay = type === 'exclusion' && req.body.twoWay;
    const count = await Participant.countDocuments({ event: ev._id, _id: { $in: [giver, receiver] } });
    if (count !== 2) throw badRequest('Both people must be participants.');
    const dup = await Rule.findOne({ event: ev._id, type, giver, receiver });
    if (dup) throw conflict('That rule already exists.');
    if (type === 'fixed') {
      const clash = await Rule.findOne({ event: ev._id, type: 'fixed', $or: [{ giver }, { receiver }] });
      if (clash) throw conflict('Each person can be in at most one fixed pair as giver and one as receiver.');
    }
    await onRulesChanged(ev);
    const r = await Rule.create({ event: ev._id, type, giver, receiver, twoWay });
    res.status(201).json({ id: String(r._id), type: r.type, giver: String(r.giver), receiver: String(r.receiver), twoWay: r.twoWay });
  });

  router.delete('/rules/:id', validate(schemas.idParam, 'params'), async (req, res) => {
    const r = await Rule.findOne({ _id: req.params.id, event: req.event._id });
    if (!r) throw notFound('Rule not found');
    await onRulesChanged(req.event);
    await r.deleteOne();
    res.status(204).end();
  });

  // ---- Draw -------------------------------------------------------------
  router.post('/draw', async (req, res) => {
    const r = await drawService.runDraw(req.event);
    res.json({ ...r, event: eventDto(req.event) });
  });

  router.post('/draw/lock', async (req, res) => {
    if (!req.event.drawn) throw conflict('Run the draw before locking it.');
    req.event.drawLocked = true;
    await req.event.save();
    res.json(eventDto(req.event));
  });

  router.post('/draw/unlock', validate(schemas.unlock), async (req, res) => {
    req.event.drawLocked = false;
    await req.event.save();
    res.json(eventDto(req.event));
  });

  router.get('/results', async (req, res) => {
    res.json(await drawService.results(req.event));
  });

  return router;
}

module.exports = { adminRoutes };
