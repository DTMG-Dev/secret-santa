'use strict';

const { Schema, model } = require('mongoose');

const ParticipantSchema = new Schema(
  {
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, trim: true, lowercase: true, maxlength: 200, default: '' },
    team: { type: String, trim: true, maxlength: 80, default: '' },
    // HMAC-SHA256 of the raw token (lookup key) and AES-256-GCM ciphertext (for display/export).
    tokenHash: { type: String, required: true, unique: true },
    tokenEnc: { type: String, required: true, select: false },
    tokenIssuedAt: { type: Date, default: Date.now },
    firstViewedAt: { type: Date, default: null },
    lastViewedAt: { type: Date, default: null },
    viewCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = model('Participant', ParticipantSchema, 'participants');
