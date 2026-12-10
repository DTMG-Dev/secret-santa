'use strict';

const { Schema, model } = require('mongoose');

/** Seeded from environment variables at start-up. No public sign-up. */
const AdminSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    passwordHash: { type: String, required: true },
    // Bumped when the password changes so existing sessions are invalidated.
    sessionVersion: { type: Number, default: 1 },
  },
  { timestamps: true }
);

module.exports = model('Admin', AdminSchema, 'admins');
