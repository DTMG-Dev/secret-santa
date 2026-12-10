'use strict';

/**
 * Assignment tests against a real MongoDB (indexes, atomic updates, races).
 * Skipped unless TEST_MONGODB_URI is set. Uses a throwaway database that is
 * dropped afterwards, e.g.:
 *   TEST_MONGODB_URI="mongodb+srv://..." npm test
 */
const mongoose = require('mongoose');
const crypto = require('node:crypto');
const { SantaUser } = require('../src/models/SantaUser');
const { revealFor } = require('../src/services/assign');

const URI = process.env.TEST_MONGODB_URI;
const run = URI ? describe : describe.skip;

jest.setTimeout(120_000);

run('assignment against real MongoDB', () => {
  beforeAll(async () => {
    await mongoose.connect(URI, { dbName: `secret-santa-test-${crypto.randomBytes(4).toString('hex')}` });
    await SantaUser.syncIndexes();
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  beforeEach(() => SantaUser.deleteMany({}));

  const addUsers = (n, prefix = 'User') =>
    SantaUser.insertMany(Array.from({ length: n }, (_, i) => ({ name: `${prefix} ${i}`, email: `${prefix.toLowerCase()}${i}@x.io` })));

  async function expectValidPartialMatching() {
    const all = await SantaUser.find({}).lean();
    const keys = all.filter((u) => u.santaKey).map((u) => String(u.santaKey));
    expect(new Set(keys).size).toBe(keys.length); // nobody receives twice
    for (const u of all) if (u.santaKey) expect(String(u.santaKey)).not.toBe(String(u._id)); // nobody gets themselves
    const ids = new Set(all.map((u) => String(u._id)));
    for (const k of keys) expect(ids.has(k)).toBe(true);
    return all;
  }

  test('unique partial index exists on santaKey', async () => {
    const idx = await SantaUser.collection.indexes();
    const s = idx.find((i) => i.name === 'santaKey_unique');
    expect(s.unique).toBe(true);
    expect(s.partialFilterExpression).toEqual({ santaKey: { $exists: true } });
  });

  test('re-entering a code returns the same person', async () => {
    const users = await addUsers(5);
    const first = await revealFor(String(users[0]._id));
    for (let i = 0; i < 5; i++) expect(await revealFor(String(users[0]._id))).toBe(first);
  });

  test('everyone revealing at the same moment yields one valid gift each', async () => {
    const n = 25;
    const users = await addUsers(n);
    const names = await Promise.all(users.map((u) => revealFor(String(u._id))));
    const all = await expectValidPartialMatching();
    expect(all.every((u) => u.santaKey)).toBe(true);
    expect(new Set(names).size).toBe(n);
    // Names returned match what was stored.
    const byId = new Map(all.map((u) => [String(u._id), u]));
    users.forEach((u, i) => expect(byId.get(String(byId.get(String(u._id)).santaKey)).name).toBe(names[i]));
  });

  test('the same person revealing many times at once gets exactly one assignment', async () => {
    const users = await addUsers(6);
    const names = await Promise.all(Array.from({ length: 10 }, () => revealFor(String(users[0]._id))));
    expect(new Set(names).size).toBe(1);
    await expectValidPartialMatching();
  });

  test('sequential reveals never strand the last person', async () => {
    for (let round = 0; round < 15; round++) {
      await SantaUser.deleteMany({});
      const users = await addUsers(4);
      for (const u of users) await revealFor(String(u._id));
      const all = await expectValidPartialMatching();
      expect(all.every((u) => u.santaKey)).toBe(true);
    }
  });

  test('a late registration whose only option is themselves is swapped in', async () => {
    const users = await addUsers(3);
    for (const u of users) await revealFor(String(u._id));
    const [late] = await addUsers(1, 'Late');
    const name = await revealFor(String(late._id));
    expect(name).toMatch(/^User /);
    const all = await expectValidPartialMatching();
    expect(all.every((u) => u.santaKey)).toBe(true);
    expect(all.some((u) => String(u.santaKey) === String(late._id))).toBe(true);
  });

  test('a single user gets a clear "nobody left" error', async () => {
    const [only] = await addUsers(1);
    await expect(revealFor(String(only._id))).rejects.toMatchObject({ code: 'no_giftees' });
  });

  test('unknown code is rejected', async () => {
    await addUsers(2);
    await expect(revealFor(String(new mongoose.Types.ObjectId()))).rejects.toMatchObject({ code: 'unknown_code' });
  });
});
