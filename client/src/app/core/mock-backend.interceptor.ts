/**
 * In-browser mock of the REST API, for UI development without MongoDB.
 * Enabled only by `ng serve --configuration mock` (environment.mock = true).
 * State lives in localStorage so it survives reloads. Mock admin login:
 *   username: admin   password: santa-demo-pass
 * Never part of a production build's behaviour (environment.mock is false there).
 */
import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, of, throwError, timer } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import type { EventInfo, Participant, Rule } from './models';

interface MockParticipant extends Omit<Participant, 'link'> {
  token: string;
}
interface MockState {
  event: EventInfo;
  participants: MockParticipant[];
  rules: Rule[];
  assignments: Record<string, string>; // giver -> receiver
  loggedIn: boolean;
}

const KEY = 'secret-santa-mock-v1';
const MOCK_USER = 'admin';
const MOCK_PASS = 'santa-demo-pass';

function rand(max: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / max) * max;
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
}
function token(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function id(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, '0')).join('');
}
function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function seedState(): MockState {
  const people: [string, string, string][] = [
    ['Alice Johnson', 'alice@example.com', 'Platform'],
    ['Bob Smith', 'bob@example.com', 'Platform'],
    ['Carla Gomez', 'carla@example.com', 'Design'],
    ['Dev Patel', 'dev@example.com', 'Design'],
    ['Erin O’Neil', 'erin@example.com', 'Sales'],
    ['Farah Haddad', 'farah@example.com', 'Sales'],
    ['George Lin', 'george@example.com', 'Support'],
    ['Hana Sato', 'hana@example.com', 'Support'],
    ['Ivan Petrov', '', 'Platform'],
    ['Julia Rossi', '', 'Finance'],
  ];
  const now = new Date().toISOString();
  return {
    loggedIn: false,
    event: {
      id: id(),
      name: 'Team Secret Santa 2026',
      budget: '€25',
      exchangeDate: '2026-12-18T00:00:00.000Z',
      message: 'Gifts go under the tree in the kitchen by Thursday noon. Keep it a secret! 🎄',
      options: { noMutual: true, avoidSameTeam: false },
      drawn: false,
      drawLocked: false,
      drawStale: false,
      lastDrawAt: null,
      drawLog: [],
    },
    participants: people.map(([name, email, team]) => ({
      id: id(),
      name,
      email,
      team,
      token: token(),
      tokenIssuedAt: now,
      firstViewedAt: null,
      lastViewedAt: null,
      viewCount: 0,
    })),
    rules: [],
    assignments: {},
  };
}

function load(): MockState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as MockState;
  } catch {
    /* ignore */
  }
  const s = seedState();
  save(s);
  return s;
}
function save(s: MockState) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

class MockError {
  constructor(
    public status: number,
    public body: unknown,
  ) {}
}
const fail = (status: number, error: string, details?: unknown) => {
  throw new MockError(status, { error, ...(details ? { details } : {}) });
};

function linkOf(p: MockParticipant) {
  return `${location.origin}/s/${p.token}`;
}
function publicP(p: MockParticipant): Participant {
  const { token: _t, ...rest } = p;
  return { ...rest, link: linkOf(p) };
}
function eventDto(s: MockState): EventInfo {
  return {
    ...s.event,
    participantCount: s.participants.length,
    viewedCount: s.participants.filter((p) => p.firstViewedAt).length,
  };
}
function nameOf(s: MockState, pid: string) {
  return s.participants.find((p) => p.id === pid)?.name ?? '?';
}

function membershipChange(s: MockState) {
  if (s.event.drawLocked) fail(409, 'The draw is locked. Unlock it before adding or removing participants.');
  if (s.event.drawn) {
    s.assignments = {};
    s.event.drawn = false;
    s.event.drawStale = false;
  }
}
function rulesChange(s: MockState) {
  if (s.event.drawLocked) fail(409, 'The draw is locked. Unlock it before changing rules.');
  if (s.event.drawn) s.event.drawStale = true;
}

/** Simplified draw for the mock: chains of fixed pairs are linked into one random circle. */
function mockDraw(s: MockState) {
  const ids = s.participants.map((p) => p.id);
  const n = ids.length;
  if (n < (s.event.options.noMutual ? 3 : 2)) fail(409, 'Not enough participants.', { conflicts: ['Add at least 3 people.'] });
  const fixed = new Map(s.rules.filter((r) => r.type === 'fixed').map((r) => [r.giver, r.receiver]));
  const fixedIn = new Set(fixed.values());
  const excluded = new Set<string>();
  for (const r of s.rules.filter((x) => x.type === 'exclusion')) {
    excluded.add(`${r.giver}|${r.receiver}`);
    if (r.twoWay) excluded.add(`${r.receiver}|${r.giver}`);
  }
  for (const [g, r] of fixed) {
    if (excluded.has(`${g}|${r}`)) {
      fail(409, 'The rules conflict with each other.', {
        conflicts: [`Fixed pair: ${nameOf(s, g)} → ${nameOf(s, r)} contradicts an exclusion.`],
      });
    }
  }
  const team = new Map(s.participants.map((p) => [p.id, p.team.trim().toLowerCase()]));
  const chains: string[][] = [];
  for (const start of ids.filter((x) => !fixedIn.has(x))) {
    const c = [start];
    let cur = fixed.get(start);
    while (cur && c.length <= n) {
      c.push(cur);
      cur = fixed.get(cur);
    }
    chains.push(c);
  }
  if (chains.flat().length !== n) fail(409, 'The rules conflict with each other.', { conflicts: ['Fixed pairs form a closed loop.'] });
  for (let attempt = 0; attempt < 20000; attempt++) {
    const order = shuffle([...chains]).flat();
    const ok = order.every((g, i) => {
      const r = order[(i + 1) % n];
      if (fixed.get(g) === r) return true;
      if (excluded.has(`${g}|${r}`)) return false;
      if (s.event.options.avoidSameTeam && team.get(g) && team.get(g) === team.get(r)) return false;
      return true;
    });
    if (ok) {
      s.assignments = Object.fromEntries(order.map((g, i) => [g, order[(i + 1) % n]]));
      const now = new Date().toISOString();
      s.event.drawn = true;
      s.event.drawStale = false;
      s.event.lastDrawAt = now;
      s.event.drawLog = [...s.event.drawLog, now];
      return { count: n, drawnAt: now, event: eventDto(s) };
    }
  }
  return fail(409, 'No valid draw exists with the current rules.', {
    conflicts: ['No single circle covering everyone satisfies all the rules (mock backend).'],
  });
}

function parseLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

function handle(req: HttpRequest<unknown>): { status: number; body: unknown; text?: boolean } {
  const s = load();
  const url = req.url.split('?')[0];
  const m = req.method;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const ok = (b: unknown, status = 200) => ({ status, body: b });

  // ---- Participant (public) ----
  let mt = url.match(/^\/api\/s\/([^/]+)(\/reveal)?$/);
  if (mt) {
    const me = s.participants.find((p) => p.token === decodeURIComponent(mt![1]));
    if (!me) return ok({ status: 'invalid', firstName: null, receiverName: null, event: null });
    const ev = { name: s.event.name, budget: s.event.budget, exchangeDate: s.event.exchangeDate, message: s.event.message };
    const base = { firstName: me.name.split(/\s+/)[0], receiverName: null, event: ev };
    const recv = s.event.drawn ? s.assignments[me.id] : undefined;
    if (!recv) return ok({ status: 'pending', ...base });
    if (!mt[2]) return ok({ status: 'ready', ...base });
    const now = new Date().toISOString();
    me.firstViewedAt ??= now;
    me.lastViewedAt = now;
    me.viewCount++;
    save(s);
    return ok({ status: 'ready', ...base, receiverName: nameOf(s, recv) });
  }

  // ---- Auth ----
  if (url === '/api/auth/login' && m === 'POST') {
    if (body['username'] !== MOCK_USER || body['password'] !== MOCK_PASS) fail(401, 'Wrong username or password');
    s.loggedIn = true;
    save(s);
    return ok({ username: MOCK_USER });
  }
  if (url === '/api/auth/logout') {
    s.loggedIn = false;
    save(s);
    return ok(null, 204);
  }
  if (!s.loggedIn) fail(401, 'Not signed in');
  if (url === '/api/auth/me') return ok({ username: MOCK_USER });

  // ---- Admin ----
  if (url === '/api/admin/event' && m === 'GET') return ok(eventDto(s));
  if (url === '/api/admin/event' && m === 'PUT') {
    Object.assign(s.event, body);
    save(s);
    return ok(eventDto(s));
  }
  if (url === '/api/admin/event/options' && m === 'PUT') {
    const changed = Object.entries(body).some(([k, v]) => s.event.options[k as 'noMutual'] !== v);
    if (changed) rulesChange(s);
    Object.assign(s.event.options, body);
    save(s);
    return ok(eventDto(s));
  }
  if (url === '/api/admin/participants' && m === 'GET') {
    return ok([...s.participants].sort((a, b) => a.name.localeCompare(b.name)).map(publicP));
  }
  const addMany = (rows: { name: string; email: string; team: string }[]) => {
    const keyOf = (p: { name: string; email: string }) => `${p.name.toLowerCase()}|${p.email.toLowerCase()}`;
    const seen = new Set(s.participants.map(keyOf));
    const skipped: string[] = [];
    const add: MockParticipant[] = [];
    for (const r of rows) {
      if (!r.name) continue;
      if (seen.has(keyOf(r))) {
        skipped.push(r.name);
        continue;
      }
      seen.add(keyOf(r));
      add.push({ ...r, id: id(), token: token(), tokenIssuedAt: new Date().toISOString(), firstViewedAt: null, lastViewedAt: null, viewCount: 0 });
    }
    if (add.length) membershipChange(s);
    s.participants.push(...add);
    save(s);
    return { added: add.length, skipped };
  };
  if (url === '/api/admin/participants' && m === 'POST') {
    const r = addMany([{ name: String(body['name'] ?? '').trim(), email: String(body['email'] ?? '').trim(), team: String(body['team'] ?? '').trim() }]);
    if (!r.added) fail(409, `${body['name']} is already on the list.`);
    return ok(r, 201);
  }
  if (url === '/api/admin/participants/bulk' && m === 'POST') {
    const lines = parseLines(String(body['text'] ?? ''));
    const rows =
      body['format'] === 'csv'
        ? lines
            .filter((l, i) => !(i === 0 && /^name\s*,/i.test(l)))
            .map((l) => {
              const [name = '', email = '', team = ''] = l.split(',').map((x) => x.trim().replace(/^"|"$/g, ''));
              return { name, email, team };
            })
        : lines.map((name) => ({ name, email: '', team: '' }));
    if (!rows.length) fail(400, 'No names found.');
    return ok(addMany(rows), 201);
  }
  mt = url.match(/^\/api\/admin\/participants\/([a-f0-9]+)(\/regenerate-link)?$/);
  if (mt) {
    const p = s.participants.find((x) => x.id === mt![1]);
    if (!p) fail(404, 'Participant not found');
    if (mt[2]) {
      p!.token = token();
      p!.tokenIssuedAt = new Date().toISOString();
      p!.firstViewedAt = p!.lastViewedAt = null;
      p!.viewCount = 0;
      save(s);
      return ok({ link: linkOf(p!) });
    }
    if (m === 'PATCH') {
      Object.assign(p!, body);
      save(s);
      return ok(publicP(p!));
    }
    if (m === 'DELETE') {
      membershipChange(s);
      s.participants = s.participants.filter((x) => x.id !== p!.id);
      s.rules = s.rules.filter((r) => r.giver !== p!.id && r.receiver !== p!.id);
      save(s);
      return ok(null, 204);
    }
  }
  if (url === '/api/admin/links.csv') {
    const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const rows = s.participants.map((p) => [p.name, p.email, p.team, linkOf(p)].map(esc).join(','));
    return { status: 200, body: ['name,email,team,link', ...rows].join('\r\n') + '\r\n', text: true };
  }
  if (url === '/api/admin/rules' && m === 'GET') return ok(s.rules);
  if (url === '/api/admin/rules' && m === 'POST') {
    const r = body as unknown as Rule;
    if (r.giver === r.receiver) fail(400, 'Giver and receiver must be different people');
    if (s.rules.some((x) => x.type === r.type && x.giver === r.giver && x.receiver === r.receiver)) fail(409, 'That rule already exists.');
    if (r.type === 'fixed' && s.rules.some((x) => x.type === 'fixed' && (x.giver === r.giver || x.receiver === r.receiver))) {
      fail(409, 'Each person can be in at most one fixed pair as giver and one as receiver.');
    }
    rulesChange(s);
    const rule: Rule = { id: id(), type: r.type, giver: r.giver, receiver: r.receiver, twoWay: r.type === 'exclusion' && !!r.twoWay };
    s.rules.push(rule);
    save(s);
    return ok(rule, 201);
  }
  mt = url.match(/^\/api\/admin\/rules\/([a-f0-9]+)$/);
  if (mt && m === 'DELETE') {
    rulesChange(s);
    s.rules = s.rules.filter((r) => r.id !== mt![1]);
    save(s);
    return ok(null, 204);
  }
  if (url === '/api/admin/draw' && m === 'POST') {
    if (s.event.drawLocked) fail(409, 'The draw is locked. Unlock it before re-drawing.');
    const r = mockDraw(s);
    save(s);
    return ok(r);
  }
  if (url === '/api/admin/draw/lock') {
    if (!s.event.drawn) fail(409, 'Run the draw before locking it.');
    s.event.drawLocked = true;
    save(s);
    return ok(eventDto(s));
  }
  if (url === '/api/admin/draw/unlock') {
    s.event.drawLocked = false;
    save(s);
    return ok(eventDto(s));
  }
  if (url === '/api/admin/results') {
    const ids = Object.keys(s.assignments);
    if (!ids.length) return ok([]);
    const start = ids.sort((a, b) => nameOf(s, a).localeCompare(nameOf(s, b)))[0];
    const rows = [];
    let cur = start;
    do {
      const r = s.assignments[cur];
      const ref = (x: string) => {
        const p = s.participants.find((q) => q.id === x)!;
        return { id: x, name: p.name, team: p.team };
      };
      rows.push({ giver: ref(cur), receiver: ref(r) });
      cur = r;
    } while (cur !== start && rows.length <= ids.length);
    return ok(rows);
  }
  return fail(404, 'Not found');
}

export const mockBackendInterceptor: HttpInterceptorFn = (req, next): Observable<HttpEvent<unknown>> => {
  if (!req.url.startsWith('/api/')) return next(req);
  const isParticipant = req.url.startsWith('/api/s/');
  return timer(isParticipant ? 350 : 150).pipe(
    mergeMap(() => {
      try {
        const r = handle(req);
        return of(new HttpResponse({ status: r.status, body: r.body, url: req.url }));
      } catch (e) {
        if (e instanceof MockError) {
          return throwError(() => new HttpErrorResponse({ status: e.status, error: e.body, url: req.url }));
        }
        return throwError(() => new HttpErrorResponse({ status: 500, error: { error: 'Mock error' }, url: req.url }));
      }
    }),
  );
};

/** Reset helper exposed on window in mock mode: `ssMockReset()`. */
export function installMockHelpers() {
  (window as unknown as Record<string, unknown>)['ssMockReset'] = () => {
    localStorage.removeItem(KEY);
    location.reload();
  };
}
