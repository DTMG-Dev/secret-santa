'use strict';

/**
 * MongoDB rate-limit store against a real MongoDB (skipped unless TEST_MONGODB_URI).
 * Proves limits are shared between app instances, as on Vercel.
 */
const mongoose = require('mongoose');
const crypto = require('node:crypto');
const request = require('supertest');
const { MongoRateLimitStore } = require('../src/rateLimitStore');
const { createApp } = require('../src/app');
const { testConfig } = require('./helpers');

const ORIGIN = 'http://localhost:3000';

const URI = process.env.TEST_MONGODB_URI;
const run = URI ? describe : describe.skip;
jest.setTimeout(120_000);

run('MongoDB rate-limit store', () => {
  beforeAll(async () => {
    await mongoose.connect(URI, { dbName: `secret-santa-test-${crypto.randomBytes(4).toString('hex')}` });
    await MongoRateLimitStore.ensureIndexes();
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  test('counts, decrements, resets, and starts a new window after expiry', async () => {
    const s = new MongoRateLimitStore('t1:');
    s.init({ windowMs: 1500 });
    expect((await s.increment('ip')).totalHits).toBe(1);
    expect((await s.increment('ip')).totalHits).toBe(2);
    await s.decrement('ip');
    expect((await s.get('ip')).totalHits).toBe(1);
    await s.resetKey('ip');
    expect(await s.get('ip')).toBeUndefined();
    await s.increment('ip');
    await new Promise((r) => setTimeout(r, 1700));
    expect((await s.increment('ip')).totalHits).toBe(1); // window expired
  });

  test('concurrent increments are atomic', async () => {
    const s = new MongoRateLimitStore('t2:');
    s.init({ windowMs: 60_000 });
    const results = await Promise.all(Array.from({ length: 40 }, () => s.increment('same')));
    const hits = results.map((r) => r.totalHits).sort((a, b) => a - b);
    expect(hits).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });

  test('two app instances share one sign-in limit (like two serverless instances)', async () => {
    const opts = { clientDist: null, storeFor: (p) => new MongoRateLimitStore(`shared-${p}`) };
    const a = createApp(testConfig(), opts);
    const b = createApp(testConfig(), opts);
    const fail = (app) =>
      request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'admin', password: 'wrong' });
    for (let i = 0; i < 10; i++) expect((await fail(i % 2 ? a : b)).status).toBe(401);
    expect((await fail(a)).status).toBe(429);
    expect((await fail(b)).status).toBe(429);
  });
});
