'use strict';

const { Types } = require('mongoose');
const { SantaUser } = require('../models/SantaUser');

/**
 * Admin operations. Rule: a santaKey is only ever changed by an explicit admin
 * action on that one person. Nothing here changes anyone else's santaKey as a
 * side effect; conflicting requests are refused with a clear message instead.
 */
class AdminError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

const isDuplicateKey = (err) => err && err.code === 11000;

async function updateUser(id, fields) {
  const set = {};
  for (const k of ['name', 'email', 'funnyTitle', 'guessQuote']) if (fields[k] !== undefined) set[k] = fields[k];
  try {
    const u = await SantaUser.findByIdAndUpdate(id, { $set: set }, { returnDocument: 'after', runValidators: true }).lean();
    if (!u) throw new AdminError(404, 'That person no longer exists.');
    return u;
  } catch (err) {
    if (isDuplicateKey(err)) throw new AdminError(409, 'Someone with that email is already registered.');
    throw err;
  }
}

/** Delete a person, refused while someone is buying for them. */
async function deleteUser(id) {
  const u = await SantaUser.findById(id, { name: 1 }).lean();
  if (!u) throw new AdminError(404, 'That person no longer exists.');
  const santas = await SantaUser.find({ santaKey: u._id }, { name: 1 }).lean();
  if (santas.length) {
    const who = santas.map((s) => s.name).join(', ');
    throw new AdminError(
      409,
      `${who} is buying a gift for ${u.name}. Change ${who}'s giftee first, then delete ${u.name}.`
    );
  }
  await SantaUser.deleteOne({ _id: u._id });
  return { deleted: u.name };
}

/**
 * Set who `id` gifts (or clear it with `gifteeId = null`). santaKey is unique,
 * so a giftee someone else already has is refused rather than swapped.
 */
async function changeSantaKey(id, gifteeId) {
  if (gifteeId && String(gifteeId) === String(id)) {
    throw new AdminError(400, 'Someone cannot be their own Secret Santa.');
  }
  const me = await SantaUser.findById(id, { name: 1, santaKey: 1 }).lean();
  if (!me) throw new AdminError(404, 'That person no longer exists.');

  if (!gifteeId) {
    await SantaUser.updateOne({ _id: me._id }, { $unset: { santaKey: 1 } });
    return { santaKey: null, gifteeName: null };
  }

  const target = new Types.ObjectId(String(gifteeId));
  const giftee = await SantaUser.findById(target, { name: 1 }).lean();
  if (!giftee) throw new AdminError(404, 'The chosen giftee no longer exists.');

  const taken = async () => {
    const holder = await SantaUser.findOne({ santaKey: target, _id: { $ne: me._id } }, { name: 1 }).lean();
    return holder
      ? new AdminError(409, `${holder.name} is already gifting ${giftee.name}. Pick someone who is still free.`)
      : null;
  };
  const conflict = await taken();
  if (conflict) throw conflict;

  try {
    await SantaUser.updateOne({ _id: me._id }, { $set: { santaKey: target } });
  } catch (err) {
    // Someone revealed and took this giftee a moment ago.
    if (isDuplicateKey(err)) throw (await taken()) || new AdminError(409, `${giftee.name} was just taken. Pick someone else.`);
    throw err;
  }
  return { santaKey: String(target), gifteeName: giftee.name };
}

/** Admin-only: remove every santaKey so everyone reveals again from scratch. */
async function resetAllSantaKeys() {
  const r = await SantaUser.updateMany({ santaKey: { $exists: true } }, { $unset: { santaKey: 1 } });
  return { cleared: r.modifiedCount };
}

/** Admin-only: remove every person (and so every code, link and santaKey). */
async function deleteAllUsers() {
  const r = await SantaUser.deleteMany({});
  return { deleted: r.deletedCount };
}

module.exports = { updateUser, deleteUser, changeSantaKey, resetAllSantaKeys, deleteAllUsers, AdminError };
