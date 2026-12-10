'use strict';

const crypto = require('node:crypto');
const { Types } = require('mongoose');
const { SantaUser } = require('../models/SantaUser');

const MAX_ATTEMPTS = 10;

class RevealError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
    this.expose = true;
  }
}

const isDuplicateKey = (err) => err && err.code === 11000;
const pickRandom = (arr) => arr[crypto.randomInt(arr.length)];

async function nameOf(id) {
  const u = await SantaUser.findById(id, { name: 1 }).lean();
  if (!u) throw new RevealError(409, 'giftee_missing', 'Your match is no longer registered. Please contact the organizer.');
  return u.name;
}

/** Atomically set santaKey on `requesterId` if it has none yet. Returns true if we set it. */
async function claim(requesterId, gifteeId) {
  const updated = await SantaUser.findOneAndUpdate(
    { _id: requesterId, santaKey: { $exists: false } },
    { $set: { santaKey: gifteeId } },
    { returnDocument: 'after', projection: { _id: 1 } }
  ).lean();
  return Boolean(updated);
}

/**
 * Return the name of the person `requesterId` buys a gift for, assigning one
 * on first call. Safe under concurrent calls: the unique partial index on
 * santaKey stops two users taking the same giftee, and the
 * `santaKey: { $exists: false }` filter stops one user getting two. A santaKey,
 * once set, is never changed here.
 */
async function revealFor(code) {
  const requesterId = new Types.ObjectId(String(code));
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const users = await SantaUser.find({}, { _id: 1, santaKey: 1 }).lean();
    const me = users.find((u) => u._id.equals(requesterId));
    if (!me) throw new RevealError(404, 'unknown_code', 'unknown code');

    // Already assigned: always return the same person.
    if (me.santaKey) return nameOf(me.santaKey);

    if (users.length < 2) {
      throw new RevealError(409, 'no_giftees', 'There is nobody to buy a gift for yet. Ask the organizer to add more people.');
    }

    const taken = new Set(users.filter((u) => u.santaKey).map((u) => String(u.santaKey)));
    const unreceived = users.filter((u) => !taken.has(String(u._id)));
    let pool = unreceived.filter((u) => !u._id.equals(requesterId));

    // Look ahead: if exactly one other person still has to reveal and they have
    // not been picked yet, take them. Otherwise they would be left with nobody
    // but themselves.
    const othersWaiting = users.filter((u) => !u.santaKey && !u._id.equals(requesterId));
    if (othersWaiting.length === 1 && pool.some((u) => u._id.equals(othersWaiting[0]._id))) {
      pool = [othersWaiting[0]];
    }

    if (pool.length > 0) {
      const giftee = pickRandom(pool);
      try {
        if (await claim(requesterId, giftee._id)) return nameOf(giftee._id);
      } catch (err) {
        if (!isDuplicateKey(err)) throw err;
        // Someone else just took this giftee: try again with fresh data.
      }
      continue;
    }

    // Nobody is free except the requester. Existing matches are never changed
    // automatically (only an admin may change a santaKey), so stop here.
    throw new RevealError(
      409,
      'no_giftees',
      'Everyone left already has a Secret Santa, so there is nobody free for you yet. Please contact the organizer.'
    );
  }
  throw new RevealError(503, 'busy', 'Lots of people are revealing right now. Please try again in a moment.');
}

module.exports = { revealFor, RevealError, MAX_ATTEMPTS };
