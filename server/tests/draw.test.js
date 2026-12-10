'use strict';

const { draw, DrawError } = require('../src/lib/draw');

/** Deterministic rng for reproducible tests: mulberry32. */
function seeded(seed) {
  let a = seed >>> 0;
  return (max) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max);
  };
}

function people(n, teams = []) {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Person ${i}`, team: teams[i] ?? '' }));
}

function toMap(pairs) {
  return new Map(pairs.map((p) => [p.giver, p.receiver]));
}

function assertSingleCycle(pairs, ids) {
  const m = toMap(pairs);
  expect(m.size).toBe(ids.length);
  expect(new Set(pairs.map((p) => p.receiver)).size).toBe(ids.length); // receive exactly once
  let cur = ids[0];
  const seen = new Set();
  for (let i = 0; i < ids.length; i++) {
    expect(seen.has(cur)).toBe(false);
    seen.add(cur);
    cur = m.get(cur);
  }
  expect(cur).toBe(ids[0]); // back at the start after exactly n steps
  expect(seen.size).toBe(ids.length);
}

describe('draw()', () => {
  test.each([3, 4, 5, 10, 35, 60])('produces a single cycle covering everyone (n=%i)', (n) => {
    const ps = people(n);
    for (let seed = 1; seed <= 20; seed++) {
      const pairs = draw({ participants: ps, rng: seeded(seed) });
      assertSingleCycle(pairs, ps.map((p) => p.id));
    }
  });

  test('uses crypto randomness by default and still yields a valid cycle', () => {
    const ps = people(40);
    assertSingleCycle(draw({ participants: ps }), ps.map((p) => p.id));
  });

  test('nobody is matched with themselves', () => {
    const ps = people(25);
    for (let seed = 1; seed <= 50; seed++) {
      for (const { giver, receiver } of draw({ participants: ps, rng: seeded(seed) })) {
        expect(giver).not.toBe(receiver);
      }
    }
  });

  test('no mutual pairs (A→B and B→A)', () => {
    const ps = people(10);
    for (let seed = 1; seed <= 50; seed++) {
      const m = toMap(draw({ participants: ps, rng: seeded(seed), options: { noMutual: true } }));
      for (const [g, r] of m) expect(m.get(r)).not.toBe(g);
    }
  });

  test('no mutual pairs with only 2 people is reported as impossible', () => {
    expect(() => draw({ participants: people(2) })).toThrow(DrawError);
    // Without the option, 2 people is allowed (A→B→A).
    const pairs = draw({ participants: people(2), options: { noMutual: false } });
    assertSingleCycle(pairs, ['p0', 'p1']);
  });

  test('exclusions are respected (one-way and two-way)', () => {
    const ps = people(8);
    const exclusions = [
      { giver: 'p0', receiver: 'p1' },
      { giver: 'p2', receiver: 'p3', twoWay: true },
      { giver: 'p4', receiver: 'p5' },
      { giver: 'p4', receiver: 'p6' },
    ];
    for (let seed = 1; seed <= 100; seed++) {
      const m = toMap(draw({ participants: ps, exclusions, rng: seeded(seed) }));
      expect(m.get('p0')).not.toBe('p1');
      expect(m.get('p2')).not.toBe('p3');
      expect(m.get('p3')).not.toBe('p2');
      expect(['p5', 'p6']).not.toContain(m.get('p4'));
    }
  });

  test('fixed pairs are respected', () => {
    const ps = people(12);
    const fixedPairs = [
      { giver: 'p0', receiver: 'p7' },
      { giver: 'p7', receiver: 'p3' },
      { giver: 'p5', receiver: 'p11' },
    ];
    for (let seed = 1; seed <= 100; seed++) {
      const pairs = draw({ participants: ps, fixedPairs, rng: seeded(seed) });
      assertSingleCycle(pairs, ps.map((p) => p.id));
      const m = toMap(pairs);
      expect(m.get('p0')).toBe('p7');
      expect(m.get('p7')).toBe('p3');
      expect(m.get('p5')).toBe('p11');
    }
  });

  test('re-draws vary while fixed pairs stay fixed', () => {
    const ps = people(20);
    const fixedPairs = [{ giver: 'p1', receiver: 'p2' }];
    const results = new Set();
    for (let seed = 1; seed <= 10; seed++) {
      const pairs = draw({ participants: ps, fixedPairs, rng: seeded(seed) });
      expect(toMap(pairs).get('p1')).toBe('p2');
      results.add(JSON.stringify([...toMap(pairs)].sort()));
    }
    expect(results.size).toBeGreaterThan(1);
  });

  test('avoid same team is respected', () => {
    const teams = ['A', 'A', 'A', 'B', 'B', 'B', 'C', 'C', 'D', 'D'];
    const ps = people(10, teams);
    for (let seed = 1; seed <= 50; seed++) {
      const pairs = draw({ participants: ps, options: { avoidSameTeam: true }, rng: seeded(seed) });
      assertSingleCycle(pairs, ps.map((p) => p.id));
      const team = new Map(ps.map((p) => [p.id, p.team]));
      for (const { giver, receiver } of pairs) expect(team.get(giver)).not.toBe(team.get(receiver));
    }
  });

  test('works with dense exclusions where a valid cycle is unique-ish', () => {
    // Everyone may only give to the next or next-but-one person.
    const n = 30;
    const ps = people(n);
    const exclusions = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const d = (j - i + n) % n;
        if (i !== j && d !== 1 && d !== 2) exclusions.push({ giver: `p${i}`, receiver: `p${j}` });
      }
    }
    const pairs = draw({ participants: ps, exclusions, rng: seeded(7) });
    assertSingleCycle(pairs, ps.map((p) => p.id));
  });

  describe('impossible rules give a clear error naming the conflict', () => {
    function errorOf(fn) {
      try {
        fn();
      } catch (e) {
        return e;
      }
      throw new Error('expected DrawError');
    }

    test('someone excluded from everyone', () => {
      const ps = people(4);
      const exclusions = ['p1', 'p2', 'p3'].map((r) => ({ giver: 'p0', receiver: r }));
      const err = errorOf(() => draw({ participants: ps, exclusions }));
      expect(err).toBeInstanceOf(DrawError);
      expect(err.conflicts.join(' ')).toMatch(/Person 0 has nobody they're allowed to give to/);
      expect(err.conflicts.join(' ')).toMatch(/Exclusion: Person 0 must not give to Person 1/);
    });

    test('nobody may give to someone', () => {
      const ps = people(4);
      const exclusions = ['p1', 'p2', 'p3'].map((g) => ({ giver: g, receiver: 'p0' }));
      const err = errorOf(() => draw({ participants: ps, exclusions }));
      expect(err.conflicts.join(' ')).toMatch(/Nobody is allowed to give to Person 0/);
    });

    test('fixed pair contradicts an exclusion', () => {
      const err = errorOf(() =>
        draw({
          participants: people(5),
          fixedPairs: [{ giver: 'p0', receiver: 'p1' }],
          exclusions: [{ giver: 'p1', receiver: 'p0', twoWay: true }],
        })
      );
      expect(err.conflicts[0]).toMatch(/Fixed pair: Person 0 → Person 1 contradicts Exclusion/);
    });

    test('fixed pairs closing a short loop', () => {
      const err = errorOf(() =>
        draw({
          participants: people(6),
          fixedPairs: [
            { giver: 'p0', receiver: 'p1' },
            { giver: 'p1', receiver: 'p2' },
            { giver: 'p2', receiver: 'p0' },
          ],
        })
      );
      expect(err.conflicts[0]).toMatch(/close a loop that doesn't include everyone/);
    });

    test('mutual fixed pairs with no-mutual on', () => {
      const err = errorOf(() =>
        draw({
          participants: people(6),
          fixedPairs: [
            { giver: 'p0', receiver: 'p1' },
            { giver: 'p1', receiver: 'p0' },
          ],
        })
      );
      expect(err.conflicts[0]).toMatch(/mutual pair/);
    });

    test('two fixed receivers for one giver', () => {
      const err = errorOf(() =>
        draw({
          participants: people(5),
          fixedPairs: [
            { giver: 'p0', receiver: 'p1' },
            { giver: 'p0', receiver: 'p2' },
          ],
        })
      );
      expect(err.conflicts[0]).toMatch(/Person 0 has two fixed pairs/);
    });

    test('team too large for avoid-same-team', () => {
      const ps = people(6, ['A', 'A', 'A', 'A', 'B', 'C']);
      const err = errorOf(() => draw({ participants: ps, options: { avoidSameTeam: true } }));
      expect(err.conflicts.join(' ')).toMatch(/team "A" has 4 of 6 people/);
    });

    test('no Hamiltonian cycle even though everyone has options', () => {
      // Two groups that can only give within their own group -> two separate circles needed.
      const ps = people(6);
      const g1 = ['p0', 'p1', 'p2'];
      const g2 = ['p3', 'p4', 'p5'];
      const exclusions = [];
      for (const a of g1) for (const b of g2) exclusions.push({ giver: a, receiver: b, twoWay: true });
      const err = errorOf(() => draw({ participants: ps, exclusions, limits: { attempts: 3 } }));
      expect(err).toBeInstanceOf(DrawError);
      expect(err.conflicts[0]).toMatch(/No single circle/);
    });

    test('fewer than 2 people', () => {
      expect(() => draw({ participants: people(1) })).toThrow(DrawError);
    });
  });

  test('does not mutate its inputs (participants and their tokens stay untouched)', () => {
    const ps = people(6).map((p) => ({ ...p, token: `tok-${p.id}` }));
    const before = JSON.stringify(ps);
    draw({ participants: ps, rng: seeded(1) });
    draw({ participants: ps, rng: seeded(2) });
    expect(JSON.stringify(ps)).toBe(before);
  });

  test('never calls Math.random', () => {
    const spy = jest.spyOn(Math, 'random');
    draw({ participants: people(30) });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
