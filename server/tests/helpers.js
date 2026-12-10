'use strict';

const crypto = require('node:crypto');
const { loadConfig } = require('../src/config');

function testConfig(overrides = {}) {
  return loadConfig({
    NODE_ENV: 'test',
    MONGODB_URI: 'mongodb://unused',
    JWT_SECRET: 'x'.repeat(40),
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD: 'a-very-long-password',
    TOKEN_HMAC_KEY: crypto.randomBytes(32).toString('base64'),
    TOKEN_ENC_KEY: crypto.randomBytes(32).toString('base64'),
    APP_ORIGIN: 'http://localhost:3000',
    ...overrides,
  });
}

/** A chainable, awaitable stand-in for a Mongoose query that resolves to `value`. */
function q(value) {
  const query = {
    sort: () => query,
    select: () => query,
    lean: () => query,
    then: (res, rej) => Promise.resolve(value).then(res, rej),
  };
  return query;
}

module.exports = { testConfig, q };
