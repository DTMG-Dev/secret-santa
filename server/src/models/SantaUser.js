'use strict';

const crypto = require('node:crypto');
const { Schema, Types, model } = require('mongoose');

/**
 * The _id doubles as the person's secret code, so it must not be guessable.
 * Default ObjectIds are timestamp + per-process random + counter: codes created
 * by one server are near-sequential and easy to guess from your own. Using 12
 * random bytes keeps a valid ObjectId with 96 bits of entropy.
 */
function randomObjectId() {
  return new Types.ObjectId(crypto.randomBytes(12));
}

const SantaUserSchema = new Schema(
  {
    _id: { type: Schema.Types.ObjectId, default: randomObjectId },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    // "Guess who" extras, filled by import for now; no form field yet.
    funnyTitle: { type: String, trim: true, maxlength: 100 },
    guessQuote: { type: String, trim: true, maxlength: 500 },
    // _id of the person this user buys a gift for. Absent until they reveal.
    santaKey: { type: Schema.Types.ObjectId },
  },
  { versionKey: false }
);

// Each person receives exactly one gift: no two users may share a santaKey.
SantaUserSchema.index(
  { santaKey: 1 },
  { unique: true, partialFilterExpression: { santaKey: { $exists: true } }, name: 'santaKey_unique' }
);
// One registration per email, so nobody ends up with two codes.
SantaUserSchema.index({ email: 1 }, { unique: true, name: 'email_unique' });

const SantaUser = model('SantaUser', SantaUserSchema, 'santa_users');

module.exports = { SantaUser, randomObjectId };
