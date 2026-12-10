'use strict';

const bcrypt = require('bcryptjs');
const { Admin } = require('../models');

const BCRYPT_ROUNDS = 12;

/**
 * Create or update the single admin from env vars. If the password changed,
 * bump sessionVersion so old sessions stop working.
 */
async function seedAdmin({ username, password, passwordHash }) {
  const existing = await Admin.findOne({ username });
  if (existing) {
    const same = passwordHash
      ? passwordHash === existing.passwordHash
      : await bcrypt.compare(password, existing.passwordHash);
    if (!same) {
      existing.passwordHash = passwordHash || (await bcrypt.hash(password, BCRYPT_ROUNDS));
      existing.sessionVersion += 1;
      await existing.save();
    }
  } else {
    await Admin.create({ username, passwordHash: passwordHash || (await bcrypt.hash(password, BCRYPT_ROUNDS)) });
  }
  // Only one admin: remove any others (e.g. after renaming ADMIN_USERNAME).
  await Admin.deleteMany({ username: { $ne: username } });
}

module.exports = { seedAdmin, BCRYPT_ROUNDS };
