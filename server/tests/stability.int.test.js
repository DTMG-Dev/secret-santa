'use strict';

/**
 * "Once a santaKey is set it never changes by itself": every way the app can
 * touch people is run against a real MongoDB, and every santaKey is compared
 * before and after. Only the admin's change / reset / delete may move one.
 *
 * Skipped unless TEST_MONGODB_URI is set (a throwaway database is created and dropped).
 */
const mongoose = require('mongoose');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { SantaUser } = require('../src/models/SantaUser');
const { updateSettings } = require('../src/models/Setting');
const { revealFor } = require('../src/services/assign');
const { clueFor } = require('../src/services/clue');
const { changeSantaKey, deleteUser, updateUser } = require('../src/services/adminUsers');

const URI = process.env.TEST_MONGODB_URI;
const run = URI ? describe : describe.skip;
jest.setTimeout(180_000);

run('santaKeys never change unless the admin changes them', () => {
  let dbName;
  beforeAll(async () => {
    dbName = `secret-santa-stable-${crypto.randomBytes(4).toString('hex')}`;
    await mongoose.connect(URI, { dbName });
    await SantaUser.syncIndexes();
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  beforeEach(async () => {
    await SantaUser.deleteMany({});
    await mongoose.connection.db.collection('settings').deleteMany({});
  });

  const addUsers = (n, prefix = 'P') =>
    SantaUser.insertMany(
      Array.from({ length: n }, (_, i) => ({
        name: `${prefix}${i} Person`,
        email: `${prefix.toLowerCase()}${i}@x.io`,
        funnyTitle: `Title ${i}`,
        guessQuote: `Quote ${i}`,
      }))
    );
  /** id -> santaKey (or null) for everyone. */
  const snapshot = async () =>
    Object.fromEntries((await SantaUser.find({}, { santaKey: 1 }).lean()).map((u) => [String(u._id), u.santaKey ? String(u.santaKey) : null]));
  const assigned = (snap) => Object.fromEntries(Object.entries(snap).filter(([, k]) => k));
  const codes = (users) => users.map((u) => String(u._id));
  /** Everyone reveals once, one after another (first draws are not what these tests are about). */
  const revealAll = async (users) => {
    for (const c of codes(users)) await revealFor(c);
  };

  test('after everyone has revealed, three more rounds of everyone revealing at once change nothing', async () => {
    const users = await addUsers(14);
    await revealAll(users);
    const before = await snapshot();
    expect(Object.values(before).every(Boolean)).toBe(true);
    const names = {};
    for (let round = 0; round < 3; round++) {
      const got = await Promise.all(codes(users).map((c) => revealFor(c)));
      got.forEach((name, i) => {
        names[i] ??= name;
        expect(name).toBe(names[i]); // same giftee every time
      });
    }
    expect(await snapshot()).toEqual(before);
  });

  test("people revealing for the first time never move anyone who already has a giftee", async () => {
    const users = await addUsers(16);
    const firstHalf = codes(users).slice(0, 8);
    const secondHalf = codes(users).slice(8);
    for (const c of firstHalf) await revealFor(c);
    const early = assigned(await snapshot());
    // Second half reveals for the first time while the first half keeps re-opening their links.
    const results = await Promise.allSettled([
      ...secondHalf.map((c) => revealFor(c)),
      ...firstHalf.flatMap((c) => [revealFor(c), revealFor(c)]),
    ]);
    // A first draw may rarely fail with "nobody free" if the last two collide; it never swaps.
    for (const r of results) if (r.status === 'rejected') expect(r.reason.code).toBe('no_giftees');
    const after = await snapshot();
    for (const [id, key] of Object.entries(early)) expect(after[id]).toBe(key);
  });

  test('when nobody is free, the reveal fails and no existing santaKey is swapped to make room', async () => {
    const [a, b, c] = await addUsers(3);
    // Admin pairs A and B with each other, so only C itself is left un-gifted.
    await changeSantaKey(String(a._id), String(b._id));
    await changeSantaKey(String(b._id), String(a._id));
    const before = await snapshot();
    await expect(revealFor(String(c._id))).rejects.toMatchObject({ status: 409, code: 'no_giftees' });
    await expect(revealFor(String(c._id))).rejects.toMatchObject({ code: 'no_giftees' });
    expect(await snapshot()).toEqual(before);
  });

  test('editing people (name, email, title, quote) changes no santaKey', async () => {
    const users = await addUsers(8);
    await revealAll(users);
    const before = await snapshot();
    for (const [i, u] of users.entries()) {
      await updateUser(String(u._id), { name: `Renamed ${i}`, email: `new${i}@x.io`, funnyTitle: 'New title', guessQuote: 'New quote' });
    }
    expect(await snapshot()).toEqual(before);
  });

  test('turning the clue switch on and off and reading clues changes no santaKey', async () => {
    const users = await addUsers(8);
    await revealAll(users);
    const before = await snapshot();
    for (const on of [true, false, true]) {
      await updateSettings({ showQuoteClue: on });
      const clues = await Promise.all(codes(users).map((c) => clueFor(c)));
      if (on) expect(clues.every((k) => k && k.drawn && k.title)).toBe(true);
      else expect(clues.every((k) => k === null)).toBe(true);
    }
    expect(await snapshot()).toEqual(before);
  });

  test('adding people and deleting someone nobody gifts changes no other santaKey', async () => {
    const users = await addUsers(6);
    for (const c of codes(users).slice(0, 4)) await revealFor(c);
    const before = assigned(await snapshot());
    await addUsers(5, 'Late');
    const all = await snapshot();
    const giftedIds = new Set(Object.values(all).filter(Boolean));
    const free = codes(users).find((id) => !giftedIds.has(id) && !all[id]);
    if (free) await deleteUser(free);
    const after = await snapshot();
    for (const [id, key] of Object.entries(before)) expect(after[id]).toBe(key);
  });

  test('re-running the user import (with --fill-extras) changes no santaKey', async () => {
    const users = await addUsers(6);
    await SantaUser.updateMany({}, { $unset: { funnyTitle: 1, guessQuote: 1 } });
    await revealAll(users);
    const before = await snapshot();
    const file = path.join(os.tmpdir(), `people-${crypto.randomBytes(4).toString('hex')}.json`);
    fs.writeFileSync(
      file,
      JSON.stringify([
        ...users.map((u, i) => ({ name: u.name, email: u.email, funnyTitle: `T${i}`, guessQuote: `Q${i}` })),
        { name: 'Brand New', email: 'brand.new@x.io', funnyTitle: 'Newbie', guessQuote: 'Hello' },
      ])
    );
    try {
      execFileSync(process.execPath, [path.join(__dirname, '../scripts/import-users.js'), file, '--db', dbName, '--fill-extras'], {
        env: { ...process.env, MONGODB_URI: URI },
        stdio: 'pipe',
      });
    } finally {
      fs.unlinkSync(file);
    }
    const after = await snapshot();
    for (const [id, key] of Object.entries(before)) expect(after[id]).toBe(key);
    expect(await SantaUser.countDocuments({ funnyTitle: { $exists: true } })).toBe(7);
  });

  test("only the admin's change moves a santaKey, and only that person's", async () => {
    const users = await addUsers(6);
    const ids = codes(users);
    for (const c of ids.slice(0, 4)) await revealFor(c);
    const before = await snapshot();
    const taken = new Set(Object.values(before).filter(Boolean));
    const target = ids[0];
    const freeGiftee = ids.find((id) => id !== target && !taken.has(id));
    await changeSantaKey(target, freeGiftee);
    const after = await snapshot();
    expect(after[target]).toBe(freeGiftee);
    for (const id of ids.slice(1)) expect(after[id]).toBe(before[id]);
    // And the changed person keeps the new giftee on every later visit.
    const name = await revealFor(target);
    expect(await revealFor(target)).toBe(name);
    expect((await snapshot())[target]).toBe(freeGiftee);
  });
});
