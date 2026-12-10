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
const { changeSantaKey, deleteUser, updateUser, resetAllSantaKeys, deleteAllUsers } = require('../src/services/adminUsers');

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

  const byName = async () => {
    const all = await SantaUser.find({}).lean();
    const name = new Map(all.map((u) => [String(u._id), u.name]));
    return Object.fromEntries(all.map((u) => [u.name, u.santaKey ? name.get(String(u.santaKey)) : null]));
  };

  test("a late registration never changes anyone else's santaKey", async () => {
    const users = await addUsers(3);
    for (const u of users) await revealFor(String(u._id));
    const before = await byName();
    const [late] = await addUsers(1, 'Late');
    await expect(revealFor(String(late._id))).rejects.toMatchObject({ code: 'no_giftees' });
    const after = await byName();
    delete after['Late 0'];
    expect(after).toEqual(before);
  });

  test('a single user gets a clear "nobody left" error', async () => {
    const [only] = await addUsers(1);
    await expect(revealFor(String(only._id))).rejects.toMatchObject({ code: 'no_giftees' });
  });

  test('changing santaKey to a taken giftee is refused and changes nothing', async () => {
    const [a, b, c] = await addUsers(3); // User 0, 1, 2
    await SantaUser.updateOne({ _id: a._id }, { santaKey: b._id });
    await SantaUser.updateOne({ _id: b._id }, { santaKey: c._id });
    const before = await byName();
    await expect(changeSantaKey(a._id, c._id)).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/User 1 is already gifting User 2/) });
    expect(await byName()).toEqual(before);
  });

  test('changing santaKey to a free giftee only changes that person', async () => {
    const [a, b, c, d] = await addUsers(4);
    await SantaUser.updateOne({ _id: a._id }, { santaKey: b._id });
    await SantaUser.updateOne({ _id: c._id }, { santaKey: d._id });
    const r = await changeSantaKey(a._id, c._id);
    expect(r).toEqual({ santaKey: String(c._id), gifteeName: 'User 2' });
    expect(await byName()).toEqual({ 'User 0': 'User 2', 'User 1': null, 'User 2': 'User 3', 'User 3': null });
    await expectValidPartialMatching();
  });

  test('santaKey can be cleared, and cannot point at yourself', async () => {
    const [a, b] = await addUsers(2);
    await SantaUser.updateOne({ _id: a._id }, { santaKey: b._id });
    await expect(changeSantaKey(a._id, a._id)).rejects.toMatchObject({ status: 400 });
    await changeSantaKey(a._id, null);
    expect((await byName())['User 0']).toBeNull();
  });

  test('deleting someone who is being gifted is refused; otherwise only they go', async () => {
    const [a, b, c] = await addUsers(3);
    await SantaUser.updateOne({ _id: a._id }, { santaKey: b._id });
    await SantaUser.updateOne({ _id: b._id }, { santaKey: c._id });
    await expect(deleteUser(b._id)).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/User 0 is buying a gift for User 1/) });
    expect(await byName()).toEqual({ 'User 0': 'User 1', 'User 1': 'User 2', 'User 2': null });
    // User 0 is gifted by nobody, so they can go; User 1 keeps their match.
    await deleteUser(a._id);
    expect(await byName()).toEqual({ 'User 1': 'User 2', 'User 2': null });
  });

  test('reset clears every santaKey and people can reveal again', async () => {
    const users = await addUsers(4);
    for (const u of users) await revealFor(String(u._id));
    expect(await resetAllSantaKeys()).toEqual({ cleared: 4 });
    expect(Object.values(await byName()).every((v) => v === null)).toBe(true);
    for (const u of users) await revealFor(String(u._id));
    const all = await expectValidPartialMatching();
    expect(all.every((u) => u.santaKey)).toBe(true);
  });

  test('delete all removes everyone; new people can be added and revealed again', async () => {
    const users = await addUsers(3);
    for (const u of users) await revealFor(String(u._id));
    expect(await deleteAllUsers()).toEqual({ deleted: 3 });
    expect(await SantaUser.countDocuments()).toBe(0);
    await expect(revealFor(String(users[0]._id))).rejects.toMatchObject({ code: 'unknown_code' });
    const fresh = await addUsers(2, 'New');
    expect(await revealFor(String(fresh[0]._id))).toBe('New 1');
  });

  test('editing keeps email unique', async () => {
    const [a] = await addUsers(2);
    await expect(updateUser(a._id, { email: 'user1@x.io' })).rejects.toMatchObject({ status: 409 });
    expect((await updateUser(a._id, { name: 'Renamed' })).name).toBe('Renamed');
  });

  test('unknown code is rejected', async () => {
    await addUsers(2);
    await expect(revealFor(String(new mongoose.Types.ObjectId()))).rejects.toMatchObject({ code: 'unknown_code' });
  });
});
