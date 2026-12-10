'use strict';

const { Participant, Rule, Assignment } = require('../models');
const { issueToken, decryptToken } = require('../lib/tokens');
const { conflict, notFound } = require('../lib/http');

const MAX_PARTICIPANTS = 500;

function linkFor(appOrigin, token) {
  return `${appOrigin}/s/${token}`;
}

/** Adding/removing people invalidates an existing (unlocked) draw. */
async function invalidateDrawForMembershipChange(event) {
  if (event.drawLocked) {
    throw conflict('The draw is locked. Unlock it before adding or removing participants.');
  }
  if (event.drawn) {
    await Assignment.deleteMany({ event: event._id });
    event.drawn = false;
    event.drawStale = false;
    await event.save();
  }
}

async function createMany(event, people, keys) {
  const existingCount = await Participant.countDocuments({ event: event._id });
  if (existingCount + people.length > MAX_PARTICIPANTS) {
    throw conflict(`An event can have at most ${MAX_PARTICIPANTS} participants.`);
  }
  // Skip people already present (same name and email, case-insensitive).
  const existing = await Participant.find({ event: event._id }, 'name email').lean();
  const seen = new Set(existing.map((p) => dupKey(p)));
  const toCreate = [];
  const skipped = [];
  for (const p of people) {
    const k = dupKey(p);
    if (seen.has(k)) {
      skipped.push(p.name);
      continue;
    }
    seen.add(k);
    const { tokenHash, tokenEnc } = issueToken(keys);
    toCreate.push({ event: event._id, name: p.name, email: p.email || '', team: p.team || '', tokenHash, tokenEnc });
  }
  if (toCreate.length) {
    await invalidateDrawForMembershipChange(event);
    await Participant.insertMany(toCreate);
  }
  return { added: toCreate.length, skipped };
}

function dupKey(p) {
  return `${String(p.name).trim().toLowerCase()}|${String(p.email || '').trim().toLowerCase()}`;
}

async function update(event, id, patch) {
  const p = await Participant.findOne({ _id: id, event: event._id });
  if (!p) throw notFound('Participant not found');
  const teamChanged = patch.team !== undefined && patch.team !== p.team;
  Object.assign(p, patch);
  await p.save();
  if (teamChanged && event.drawn && event.options.avoidSameTeam) {
    event.drawStale = true;
    await event.save();
  }
  return p;
}

async function remove(event, id) {
  const p = await Participant.findOne({ _id: id, event: event._id });
  if (!p) throw notFound('Participant not found');
  await invalidateDrawForMembershipChange(event);
  await Rule.deleteMany({ event: event._id, $or: [{ giver: p._id }, { receiver: p._id }] });
  await p.deleteOne();
}

/** Replace a (possibly leaked) link. The draw itself is unaffected. */
async function regenerateToken(event, id, keys) {
  const p = await Participant.findOne({ _id: id, event: event._id });
  if (!p) throw notFound('Participant not found');
  const { token, tokenHash, tokenEnc } = issueToken(keys);
  p.tokenHash = tokenHash;
  p.tokenEnc = tokenEnc;
  p.tokenIssuedAt = new Date();
  p.firstViewedAt = null;
  p.lastViewedAt = null;
  p.viewCount = 0;
  await p.save();
  return token;
}

/** Admin view: every participant with their decrypted personal link. */
async function listWithLinks(event, { keys, appOrigin }) {
  const people = await Participant.find({ event: event._id }).select('+tokenEnc').sort({ name: 1 }).lean();
  return people.map((p) => ({
    id: String(p._id),
    name: p.name,
    email: p.email,
    team: p.team,
    link: linkFor(appOrigin, decryptToken(p.tokenEnc, keys.encKey)),
    tokenIssuedAt: p.tokenIssuedAt,
    firstViewedAt: p.firstViewedAt,
    lastViewedAt: p.lastViewedAt,
    viewCount: p.viewCount,
  }));
}

module.exports = { createMany, update, remove, regenerateToken, listWithLinks, linkFor, MAX_PARTICIPANTS };
