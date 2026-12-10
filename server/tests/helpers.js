'use strict';

const { loadConfig } = require('../src/config');

function testConfig(overrides = {}) {
  return loadConfig({
    NODE_ENV: 'test',
    MONGODB_URI: 'mongodb://unused',
    JWT_SECRET: 'x'.repeat(40),
    ADMIN1_USERNAME: 'admin',
    ADMIN1_PASSWORD: 'a-very-long-password',
    ADMIN2_USERNAME: 'elf',
    ADMIN2_PASSWORD: 'another-long-password',
    SANTAKEY_PASSWORD: 'key-secret',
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
