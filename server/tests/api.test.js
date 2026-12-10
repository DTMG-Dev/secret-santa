'use strict';

/**
 * HTTP-level tests with the Mongoose models mocked, so no MongoDB is needed.
 */
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { Types } = require('mongoose');
const { createApp } = require('../src/app');
const { Participant, Event, Assignment, Admin } = require('../src/models');
const { issueToken } = require('../src/lib/tokens');
const { MIN_RESPONSE_MS } = require('../src/routes/participant');
const { testConfig, q } = require('./helpers');

const config = testConfig();
const app = createApp(config, { clientDist: '/nonexistent' });
const ORIGIN = config.appOrigin;

afterEach(() => jest.restoreAllMocks());

function mockEvent(fields = {}) {
  const ev = {
    _id: new Types.ObjectId(),
    name: 'Team Santa',
    budget: '€25',
    exchangeDate: new Date('2026-12-18'),
    message: 'Have fun',
    options: { noMutual: true, avoidSameTeam: false },
    drawn: true,
    drawLocked: false,
    drawStale: false,
    drawLog: [],
    save: jest.fn(async () => ev),
    ...fields,
  };
  jest.spyOn(Event, 'findOne').mockReturnValue(q(ev));
  return ev;
}

describe('security basics', () => {
  test('sets helmet headers, no-referrer, no-store, and hides x-powered-by', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['cache-control']).toMatch(/no-store/);
    expect(res.headers['content-security-policy']).toMatch(/default-src 'self'/);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('CORS only allows the app origin', async () => {
    const ok = await request(app).get('/api/health').set('Origin', ORIGIN);
    expect(ok.headers['access-control-allow-origin']).toBe(ORIGIN);
    const evil = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(evil.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });

  test('unknown API routes return JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found' });
  });

  test('malformed JSON gets a 400 without a stack trace', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.js/);
  });

  test('unexpected errors are generic 500s', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(Admin, 'findOne').mockImplementation(() => {
      throw new Error('secret internal detail');
    });
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'a', password: 'b' });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Something went wrong' });
  });
});

describe('admin auth', () => {
  test('admin API requires a session', async () => {
    const res = await request(app).get('/api/admin/event');
    expect(res.status).toBe(401);
  });

  test('state-changing requests from another origin are rejected (CSRF)', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({ username: 'admin', password: 'x' });
    expect(res.status).toBe(403);
  });

  test('login validates input', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: '' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid input');
  });

  test('wrong password → 401; right password → httpOnly, SameSite=Strict cookie that works', async () => {
    const admin = { _id: new Types.ObjectId(), username: 'admin', passwordHash: await bcrypt.hash('correct horse battery', 4), sessionVersion: 3 };
    jest.spyOn(Admin, 'findOne').mockReturnValue(q(admin));

    const bad = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'admin', password: 'nope' });
    expect(bad.status).toBe(401);
    expect(bad.headers['set-cookie']).toBeUndefined();

    const good = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'admin', password: 'correct horse battery' });
    expect(good.status).toBe(200);
    const cookie = good.headers['set-cookie'][0];
    expect(cookie).toMatch(/^ss_admin=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);

    jest.spyOn(Admin, 'findById').mockReturnValue(q(admin));
    const me = await request(app).get('/api/auth/me').set('Cookie', cookie.split(';')[0]);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ username: 'admin' });

    // Password changed (sessionVersion bumped) → old cookie rejected.
    jest.spyOn(Admin, 'findById').mockReturnValue(q({ ...admin, sessionVersion: 4 }));
    const stale = await request(app).get('/api/auth/me').set('Cookie', cookie.split(';')[0]);
    expect(stale.status).toBe(401);
  });

  test('forged JWT is rejected', async () => {
    const res = await request(app).get('/api/admin/event').set('Cookie', 'ss_admin=eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.');
    expect(res.status).toBe(401);
  });
});

describe('participant endpoint', () => {
  const SHAPE = ['event', 'firstName', 'receiverName', 'status'];

  test('unknown and malformed tokens get the same friendly shape and a minimum response time', async () => {
    jest.spyOn(Participant, 'findOne').mockReturnValue(q(null));
    for (const tok of ['A'.repeat(32), 'short', '..%2F..%2Fetc']) {
      const t0 = Date.now();
      const res = await request(app).get(`/api/s/${tok}`);
      expect(Date.now() - t0).toBeGreaterThanOrEqual(MIN_RESPONSE_MS - 5);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'invalid', firstName: null, receiverName: null, event: null });
    }
  });

  test('before the draw: "pending" with only the first name and event info', async () => {
    const ev = mockEvent({ drawn: false });
    const { token } = issueToken(config.tokenKeys);
    jest.spyOn(Participant, 'findOne').mockReturnValue(q({ _id: new Types.ObjectId(), name: 'Alice Johnson', event: ev._id }));
    const res = await request(app).get(`/api/s/${token}`);
    expect(res.body.status).toBe('pending');
    expect(res.body.firstName).toBe('Alice');
    expect(res.body.receiverName).toBeNull();
  });

  test('lookup is by keyed hash of the token, never the raw token', async () => {
    mockEvent({ drawn: false });
    const { token, tokenHash } = issueToken(config.tokenKeys);
    const spy = jest.spyOn(Participant, 'findOne').mockReturnValue(q(null));
    await request(app).get(`/api/s/${token}`);
    expect(spy).toHaveBeenCalledWith({ tokenHash }, expect.anything());
    expect(JSON.stringify(spy.mock.calls)).not.toContain(token);
  });

  test('GET does not reveal the match; POST /reveal returns ONLY own first name + receiver name and records the view', async () => {
    const ev = mockEvent();
    const meId = new Types.ObjectId();
    const recvId = new Types.ObjectId();
    const { token } = issueToken(config.tokenKeys);
    jest.spyOn(Participant, 'findOne').mockReturnValue(q({ _id: meId, name: 'Alice Johnson', event: ev._id }));
    jest.spyOn(Assignment, 'findOne').mockReturnValue(q({ receiver: recvId }));
    jest.spyOn(Participant, 'findById').mockReturnValue(q({ _id: recvId, name: 'Bob Smith' }));
    const upd = jest.spyOn(Participant, 'updateOne').mockResolvedValue({});

    const view = await request(app).get(`/api/s/${token}`);
    expect(view.body.status).toBe('ready');
    expect(view.body.receiverName).toBeNull();
    expect(upd).not.toHaveBeenCalled();

    const res = await request(app).post(`/api/s/${token}/reveal`);
    expect(Object.keys(res.body).sort()).toEqual(SHAPE);
    expect(res.body).toMatchObject({ status: 'ready', firstName: 'Alice', receiverName: 'Bob Smith' });
    expect(Object.keys(res.body.event).sort()).toEqual(['budget', 'exchangeDate', 'message', 'name']);
    const text = JSON.stringify(res.body);
    expect(text).not.toContain(String(meId));
    expect(text).not.toContain(String(recvId));
    expect(text).not.toContain(token);
    // first view recorded only if not set yet
    expect(upd).toHaveBeenCalledWith({ _id: meId, firstViewedAt: null }, { $set: { firstViewedAt: expect.any(Date) } });
  });

  test('participant API is not cacheable', async () => {
    jest.spyOn(Participant, 'findOne').mockReturnValue(q(null));
    const res = await request(app).get(`/api/s/${'B'.repeat(32)}`);
    expect(res.headers['cache-control']).toMatch(/no-store/);
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });
});
