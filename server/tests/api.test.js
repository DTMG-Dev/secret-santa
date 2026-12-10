'use strict';

/**
 * HTTP-level tests with the Mongoose model mocked, so no MongoDB is needed.
 * The real-database concurrency tests live in assign.int.test.js.
 */
const request = require('supertest');
const { Types } = require('mongoose');
const { createApp } = require('../src/app');
const { SantaUser, randomObjectId } = require('../src/models/SantaUser');
const { testConfig, q } = require('./helpers');

const config = testConfig();
const app = createApp(config, { clientDist: '/nonexistent' });
const ORIGIN = config.appOrigin;

afterEach(() => jest.restoreAllMocks());

async function login() {
  const res = await request(app)
    .post('/api/auth/login')
    .set('Origin', ORIGIN)
    .send({ username: 'admin', password: 'a-very-long-password' });
  expect(res.status).toBe(200);
  return res.headers['set-cookie'][0].split(';')[0];
}

describe('security basics', () => {
  test('health works and API responses are no-store with no-referrer', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(res.headers['cache-control']).toMatch(/no-store/);
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('POST without a matching Origin is rejected (CSRF)', async () => {
    const res = await request(app).post('/api/reveal').set('Origin', 'https://evil.example').send({ code: 'x' });
    expect(res.status).toBe(403);
  });

  test('malformed JSON gets a clean 400', async () => {
    const res = await request(app)
      .post('/api/reveal')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/json')
      .send('{"code":');
    expect(res.status).toBe(400);
    expect(res.text).not.toMatch(/at .*\.js/);
  });

  test('unexpected errors never leak a stack trace', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(SantaUser, 'find').mockImplementation(() => {
      throw new Error('boom /secret/path.js');
    });
    const res = await request(app).post('/api/reveal').set('Origin', ORIGIN).send({ code: String(randomObjectId()) });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/boom|secret|\.js/);
  });
});

describe('admin auth', () => {
  test('wrong password is rejected', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'admin', password: 'nope' });
    expect(res.status).toBe(401);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('login sets an httpOnly SameSite=Strict cookie', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ username: 'admin', password: 'a-very-long-password' });
    expect(res.status).toBe(200);
    const c = res.headers['set-cookie'][0];
    expect(c).toMatch(/HttpOnly/);
    expect(c).toMatch(/SameSite=Strict/);
  });

  test('admin API requires a session', async () => {
    expect((await request(app).get('/api/admin/users')).status).toBe(401);
    expect((await request(app).post('/api/admin/users').set('Origin', ORIGIN).send({ name: 'A', email: 'a@x.io' })).status).toBe(401);
    expect((await request(app).get('/api/admin/users').set('Cookie', 'ss_admin=forged')).status).toBe(401);
  });

  test('a session dies when the admin password changes', async () => {
    const cookie = await login();
    const other = createApp(testConfig({ ADMIN1_PASSWORD: 'changed-long-password' }), { clientDist: '/nonexistent' });
    expect((await request(other).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(200);
  });
});

describe('two admins', () => {
  test('the second admin can sign in and use the admin API', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ username: 'elf', password: 'another-long-password' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ username: 'elf' });
    const cookie = res.headers['set-cookie'][0].split(';')[0];
    jest.spyOn(SantaUser, 'find').mockReturnValue(q([]));
    expect((await request(app).get('/api/admin/users').set('Cookie', cookie)).status).toBe(200);
  });

  test("one admin's password does not work for the other username", async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ username: 'elf', password: 'a-very-long-password' });
    expect(res.status).toBe(401);
  });

  test('admin 2 is optional, but needs both values and a different username', () => {
    expect(() => testConfig({ ADMIN2_USERNAME: '', ADMIN2_PASSWORD: '' })).not.toThrow();
    expect(testConfig({ ADMIN2_USERNAME: '', ADMIN2_PASSWORD: '' }).admins).toHaveLength(1);
    expect(() => testConfig({ ADMIN2_PASSWORD: '' })).toThrow(/ADMIN2/);
    expect(() => testConfig({ ADMIN2_USERNAME: 'admin' })).toThrow(/differ/);
    expect(() => testConfig({ ADMIN1_PASSWORD: 'short', ADMIN2_PASSWORD: 'tiny' })).not.toThrow();
    expect(() => testConfig({ ADMIN1_PASSWORD: '' })).toThrow(/ADMIN1_PASSWORD/);
  });
});

describe('admin users', () => {
  test('lists users with secret codes, santaKey and giftee name', async () => {
    const cookie = await login();
    const a = randomObjectId();
    const b = randomObjectId();
    jest.spyOn(SantaUser, 'find').mockReturnValue(
      q([
        { _id: a, name: 'Alice', email: 'a@x.io', santaKey: b },
        { _id: b, name: 'Bob', email: 'b@x.io' },
      ])
    );
    const res = await request(app).get('/api/admin/users').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: String(a), name: 'Alice', email: 'a@x.io', santaKey: String(b), gifteeName: 'Bob' },
      { id: String(b), name: 'Bob', email: 'b@x.io', santaKey: null, gifteeName: null },
    ]);
  });

  test('adds a user', async () => {
    const cookie = await login();
    const id = randomObjectId();
    const create = jest.spyOn(SantaUser, 'create').mockResolvedValue({ _id: id, name: 'Bob', email: 'bob@x.io' });
    const res = await request(app)
      .post('/api/admin/users')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .send({ name: '  Bob ', email: ' BOB@x.io ' });
    expect(res.status).toBe(201);
    expect(create).toHaveBeenCalledWith({ name: 'Bob', email: 'bob@x.io' });
    expect(res.body.id).toBe(String(id));
  });

  test('validates name and email', async () => {
    const cookie = await login();
    const send = (body) => request(app).post('/api/admin/users').set('Origin', ORIGIN).set('Cookie', cookie).send(body);
    expect((await send({ name: '', email: 'a@x.io' })).status).toBe(400);
    expect((await send({ name: 'A', email: 'not-an-email' })).status).toBe(400);
    expect((await send({ name: { $gt: '' }, email: 'a@x.io' })).status).toBe(400);
  });

  test('duplicate email gives a friendly 409', async () => {
    const cookie = await login();
    jest.spyOn(SantaUser, 'create').mockRejectedValue(Object.assign(new Error('dup'), { code: 11000 }));
    const res = await request(app).post('/api/admin/users').set('Origin', ORIGIN).set('Cookie', cookie).send({ name: 'A', email: 'a@x.io' });
    expect(res.status).toBe(409);
  });
});

describe('reveal', () => {
  const reveal = (code) => request(app).post('/api/reveal').set('Origin', ORIGIN).send({ code });

  test.each(['', 'nope', 'abcdefghijkl', 'zz'.repeat(12), '{"$ne":null}'])('invalid code %p gets a friendly 404', async (code) => {
    const find = jest.spyOn(SantaUser, 'find');
    const res = await reveal(code);
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/couldn't find/);
    expect(find).not.toHaveBeenCalled();
  });

  test('non-string code is rejected', async () => {
    const res = await request(app).post('/api/reveal').set('Origin', ORIGIN).send({ code: { $ne: null } });
    expect(res.status).toBe(400);
  });

  test('unknown but well-formed code gets the same 404', async () => {
    jest.spyOn(SantaUser, 'find').mockReturnValue(q([{ _id: randomObjectId() }]));
    const res = await reveal(String(randomObjectId()));
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/couldn't find/);
  });

  test('existing assignment is returned unchanged and only the name is sent', async () => {
    const me = randomObjectId();
    const giftee = randomObjectId();
    jest.spyOn(SantaUser, 'find').mockReturnValue(q([{ _id: me, santaKey: giftee }, { _id: giftee }]));
    jest.spyOn(SantaUser, 'findById').mockReturnValue(q({ _id: giftee, name: 'Carla' }));
    const update = jest.spyOn(SantaUser, 'findOneAndUpdate');
    const res = await reveal(String(me).toUpperCase());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ name: 'Carla' });
    expect(update).not.toHaveBeenCalled();
  });

  test('a lone user is told there is nobody to buy for', async () => {
    const me = randomObjectId();
    jest.spyOn(SantaUser, 'find').mockReturnValue(q([{ _id: me }]));
    const res = await reveal(String(me));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('no_giftees');
  });

  test('ObjectId codes are random, not sequential', () => {
    const a = randomObjectId().toHexString();
    const b = randomObjectId().toHexString();
    expect(Types.ObjectId.isValid(a)).toBe(true);
    // Default ObjectIds from one process share bytes 4..8; random ones should not.
    expect(a.slice(8, 18)).not.toBe(b.slice(8, 18));
  });
});
