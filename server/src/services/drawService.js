'use strict';

const { Participant, Rule, Assignment } = require('../models');
const { draw, DrawError } = require('../lib/draw');
const { conflict } = require('../lib/http');

/**
 * Run (or re-run) the draw. Only the `assignments` collection is rewritten;
 * participants and their tokens are never touched, so links already sent
 * keep working. Fixed pairs are always honoured.
 */
async function runDraw(event, { rng } = {}) {
  if (event.drawLocked) throw conflict('The draw is locked. Unlock it before re-drawing.');

  const [people, rules] = await Promise.all([
    Participant.find({ event: event._id }, 'name team').lean(),
    Rule.find({ event: event._id }).lean(),
  ]);

  let pairs;
  try {
    pairs = draw({
      participants: people.map((p) => ({ id: String(p._id), name: p.name, team: p.team })),
      exclusions: rules.filter((r) => r.type === 'exclusion').map((r) => ({ giver: String(r.giver), receiver: String(r.receiver), twoWay: r.twoWay })),
      fixedPairs: rules.filter((r) => r.type === 'fixed').map((r) => ({ giver: String(r.giver), receiver: String(r.receiver) })),
      options: { noMutual: event.options.noMutual, avoidSameTeam: event.options.avoidSameTeam },
      ...(rng ? { rng } : {}),
    });
  } catch (err) {
    if (err instanceof DrawError) throw conflict(err.message, { conflicts: err.conflicts });
    throw err;
  }

  // Replace the previous result. Done as delete + insert; for this scale a
  // transaction is unnecessary and keeps the app working on standalone mongod.
  await Assignment.deleteMany({ event: event._id });
  await Assignment.insertMany(pairs.map((p) => ({ event: event._id, giver: p.giver, receiver: p.receiver })));

  const now = new Date();
  event.drawn = true;
  event.drawStale = false;
  event.lastDrawAt = now;
  event.drawLog.push(now);
  await event.save();
  return { count: pairs.length, drawnAt: now };
}

/** Full results in cycle order (admin only). */
async function results(event) {
  const [rows, people] = await Promise.all([
    Assignment.find({ event: event._id }).lean(),
    Participant.find({ event: event._id }, 'name team').lean(),
  ]);
  const byId = new Map(people.map((p) => [String(p._id), p]));
  const next = new Map(rows.map((r) => [String(r.giver), String(r.receiver)]));
  const out = [];
  if (!rows.length) return out;
  // Walk the circle starting from the alphabetically first giver.
  const start = [...next.keys()].sort((a, b) => (byId.get(a)?.name || '').localeCompare(byId.get(b)?.name || ''))[0];
  let cur = start;
  const seen = new Set();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const r = next.get(cur);
    out.push({
      giver: { id: cur, name: byId.get(cur)?.name ?? '(removed)', team: byId.get(cur)?.team ?? '' },
      receiver: { id: r, name: byId.get(r)?.name ?? '(removed)', team: byId.get(r)?.team ?? '' },
    });
    cur = r;
  }
  return out;
}

module.exports = { runDraw, results };
