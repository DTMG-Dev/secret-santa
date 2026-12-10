'use strict';

/**
 * Pure Secret Santa draw algorithm.
 *
 * Produces a SINGLE Hamiltonian cycle (A -> B -> C -> ... -> A) over all
 * participants that respects exclusions, fixed pairs and the optional
 * "no mutual pairs" / "avoid same team" rules.
 *
 * No I/O, no database: everything comes in as plain data, which keeps it easy
 * to unit-test. Randomness is injectable (`rng`) for deterministic tests; the
 * default is crypto.randomInt (never Math.random).
 */

const crypto = require('node:crypto');

class DrawError extends Error {
  /** @param {string} message @param {string[]} conflicts human-readable reasons */
  constructor(message, conflicts = []) {
    super(message);
    this.name = 'DrawError';
    this.conflicts = conflicts;
  }
}

/** Uniform integer in [0, max) from a CSPRNG. */
function cryptoRng(max) {
  return crypto.randomInt(max);
}

/** In-place Fisher–Yates shuffle using the supplied rng. */
function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * @typedef {{ id: string, name: string, team?: string|null }} Person
 * @typedef {{ giver: string, receiver: string, twoWay?: boolean }} Exclusion
 * @typedef {{ giver: string, receiver: string }} Pair
 *
 * @param {object} input
 * @param {Person[]} input.participants
 * @param {Exclusion[]} [input.exclusions]
 * @param {Pair[]} [input.fixedPairs]
 * @param {{ noMutual?: boolean, avoidSameTeam?: boolean }} [input.options]
 * @param {(max:number)=>number} [input.rng] returns an int in [0, max)
 * @param {{ maxStepsPerAttempt?: number, attempts?: number }} [input.limits]
 * @returns {Pair[]} pairs in cycle order
 * @throws {DrawError}
 */
function draw({
  participants,
  exclusions = [],
  fixedPairs = [],
  options = {},
  rng = cryptoRng,
  limits = {},
}) {
  const noMutual = options.noMutual !== false; // default ON
  const avoidSameTeam = !!options.avoidSameTeam;
  const maxStepsPerAttempt = limits.maxStepsPerAttempt ?? 200_000;
  const attempts = limits.attempts ?? 25;

  const ids = participants.map((p) => String(p.id));
  const n = ids.length;
  const byId = new Map(participants.map((p) => [String(p.id), p]));
  const nameOf = (id) => byId.get(id)?.name ?? '(unknown)';
  const teamOf = (id) => normTeam(byId.get(id)?.team);

  if (new Set(ids).size !== n) throw new DrawError('Duplicate participant ids.', ['Duplicate participant ids.']);
  if (n < 2) {
    throw new DrawError('Not enough participants.', ['At least 2 participants are needed for a draw (3 or more with "No mutual pairs").']);
  }
  if (noMutual && n < 3) {
    throw new DrawError('Not enough participants.', [
      'With only 2 participants the only possible draw is A→B→A, which is a mutual pair. Add a third person or turn off "No mutual pairs".',
    ]);
  }

  const conflicts = [];

  // ---- Exclusions -------------------------------------------------------
  const excluded = new Set(); // "g|r"
  const exclusionReasons = new Map(); // "g|r" -> text
  for (const ex of exclusions) {
    const g = String(ex.giver);
    const r = String(ex.receiver);
    if (!byId.has(g) || !byId.has(r)) continue; // stale rule; ignore
    const label = `Exclusion: ${nameOf(g)} must not give to ${nameOf(r)}${ex.twoWay ? ' (two-way)' : ''}`;
    excluded.add(key(g, r));
    exclusionReasons.set(key(g, r), label);
    if (ex.twoWay) {
      excluded.add(key(r, g));
      exclusionReasons.set(key(r, g), label);
    }
  }

  // ---- Fixed pairs ------------------------------------------------------
  const fixedOut = new Map();
  const fixedIn = new Map();
  for (const fp of fixedPairs) {
    const g = String(fp.giver);
    const r = String(fp.receiver);
    if (!byId.has(g) || !byId.has(r)) continue;
    const label = `Fixed pair: ${nameOf(g)} → ${nameOf(r)}`;
    if (g === r) {
      conflicts.push(`${label} — a person cannot give to themselves.`);
      continue;
    }
    if (fixedOut.has(g) && fixedOut.get(g) !== r) {
      conflicts.push(`${nameOf(g)} has two fixed pairs (→ ${nameOf(fixedOut.get(g))} and → ${nameOf(r)}); everyone gives exactly one gift.`);
      continue;
    }
    if (fixedIn.has(r) && fixedIn.get(r) !== g) {
      conflicts.push(`${nameOf(r)} is the fixed receiver of both ${nameOf(fixedIn.get(r))} and ${nameOf(g)}; everyone receives exactly one gift.`);
      continue;
    }
    if (excluded.has(key(g, r))) {
      conflicts.push(`${label} contradicts ${exclusionReasons.get(key(g, r))}.`);
    }
    fixedOut.set(g, r);
    fixedIn.set(r, g);
  }

  // Mutual fixed pairs and closed loops of fixed pairs shorter than everyone.
  const seenLoop = new Set();
  for (const start of fixedOut.keys()) {
    if (seenLoop.has(start)) continue;
    const chain = [start];
    let cur = fixedOut.get(start);
    while (cur !== undefined && cur !== start && chain.length <= n) {
      chain.push(cur);
      cur = fixedOut.get(cur);
    }
    if (cur === start) {
      chain.forEach((c) => seenLoop.add(c));
      if (chain.length === 2 && noMutual) {
        conflicts.push(`Fixed pairs ${nameOf(chain[0])} → ${nameOf(chain[1])} and ${nameOf(chain[1])} → ${nameOf(chain[0])} form a mutual pair, but "No mutual pairs" is ON.`);
      } else if (chain.length < n) {
        conflicts.push(`Fixed pairs ${[...chain, start].map(nameOf).join(' → ')} close a loop that doesn't include everyone, so a single circle is impossible.`);
      }
    }
  }

  if (conflicts.length) throw new DrawError('The rules conflict with each other.', conflicts);

  // ---- Allowed edges ----------------------------------------------------
  // out[g] = receivers g may be assigned to.
  const out = new Map();
  for (const g of ids) {
    if (fixedOut.has(g)) {
      out.set(g, [fixedOut.get(g)]); // fixed pairs override "avoid same team"
      continue;
    }
    const opts = [];
    for (const r of ids) {
      if (r === g) continue;
      if (excluded.has(key(g, r))) continue;
      if (fixedIn.has(r)) continue; // r is reserved for their fixed giver
      if (avoidSameTeam && teamOf(g) && teamOf(g) === teamOf(r)) continue;
      opts.push(r);
    }
    out.set(g, opts);
  }
  const inCount = new Map(ids.map((id) => [id, 0]));
  for (const g of ids) for (const r of out.get(g)) inCount.set(r, inCount.get(r) + 1);

  for (const g of ids) {
    if (out.get(g).length === 0) {
      conflicts.push(`${nameOf(g)} has nobody they're allowed to give to. ${describeRulesFor(g, 'giver')}`);
    }
  }
  for (const r of ids) {
    if (inCount.get(r) === 0) {
      conflicts.push(`Nobody is allowed to give to ${nameOf(r)}. ${describeRulesFor(r, 'receiver')}`);
    }
  }

  // Pigeonhole for "avoid same team": in a single circle no two members of a
  // team may be adjacent, so a team can hold at most floor(n/2) people
  // (unless fixed pairs deliberately link team-mates).
  if (avoidSameTeam) {
    const teams = new Map();
    for (const id of ids) {
      const t = teamOf(id);
      if (!t) continue;
      if (!teams.has(t)) teams.set(t, []);
      teams.get(t).push(id);
    }
    for (const [t, members] of teams) {
      const fixedInside = members.some((m) => fixedOut.has(m) && teamOf(fixedOut.get(m)) === t);
      if (!fixedInside && members.length > Math.floor(n / 2)) {
        conflicts.push(`"Avoid same team" is ON but team "${byId.get(members[0]).team}" has ${members.length} of ${n} people; at most ${Math.floor(n / 2)} can fit without two team-mates giving to each other.`);
      }
    }
  }

  if (conflicts.length) throw new DrawError('The rules conflict with each other.', conflicts);

  // ---- Randomised backtracking search for a Hamiltonian cycle -----------
  const outSet = new Map(ids.map((g) => [g, new Set(out.get(g))]));

  for (let attempt = 0; attempt < attempts; attempt++) {
    const start = ids[rng(n)];
    const result = searchCycle(start);
    if (result) return result;
  }

  // Give the organiser something actionable: the most constrained people.
  const tight = ids
    .map((id) => ({ id, outN: out.get(id).length, inN: inCount.get(id) }))
    .sort((a, b) => Math.min(a.outN, a.inN) - Math.min(b.outN, b.inN))
    .slice(0, 3)
    .map(({ id, outN, inN }) => `${nameOf(id)} can give to ${outN} and receive from ${inN} people. ${describeRulesFor(id, 'both')}`);
  throw new DrawError('No valid draw exists with the current rules.', [
    'No single circle covering everyone satisfies all the rules. Try relaxing some exclusions, fixed pairs or the "Avoid same team" option.',
    ...tight,
  ]);

  // ---------------------------------------------------------------------
  function searchCycle(start) {
    const visited = new Set([start]);
    const path = [start];
    // Stack of candidate lists, one per path position.
    const stack = [candidatesFrom(start, visited)];
    let steps = 0;

    while (stack.length) {
      if (++steps > maxStepsPerAttempt) return null;
      const cands = stack[stack.length - 1];
      if (cands.length === 0) {
        stack.pop();
        visited.delete(path.pop());
        continue;
      }
      const next = cands.pop();
      path.push(next);
      visited.add(next);
      if (path.length === n) {
        if (outSet.get(next).has(start)) {
          return path.map((g, i) => ({ giver: g, receiver: path[(i + 1) % n] }));
        }
        path.pop();
        visited.delete(next);
        continue;
      }
      if (!forwardCheck(visited, next, start)) {
        path.pop();
        visited.delete(next);
        continue;
      }
      stack.push(candidatesFrom(next, visited));
    }
    return null;
  }

  function candidatesFrom(node, visited) {
    return shuffle(out.get(node).filter((r) => !visited.has(r)), rng);
  }

  /**
   * Cheap pruning: every unvisited person must still be reachable from some
   * unvisited person or the current tail, and the start must still be
   * reachable from some unvisited person.
   */
  function forwardCheck(visited, tail, start) {
    const remaining = ids.filter((id) => !visited.has(id));
    for (const r of remaining) {
      let ok = outSet.get(tail).has(r);
      for (const g of remaining) {
        if (ok) break;
        if (g !== r && outSet.get(g).has(r)) ok = true;
      }
      if (!ok) return false;
    }
    return remaining.some((g) => outSet.get(g).has(start));
  }

  function describeRulesFor(id, role) {
    const rules = [];
    for (const [k, label] of exclusionReasons) {
      const [g, r] = k.split('|');
      if ((role !== 'receiver' && g === id) || (role !== 'giver' && r === id)) rules.push(label);
    }
    for (const [g, r] of fixedOut) {
      if (g === id || r === id) {
        rules.push(`Fixed pair: ${nameOf(g)} → ${nameOf(r)}`);
      }
    }
    if (avoidSameTeam && teamOf(id)) rules.push(`Avoid same team (team "${byId.get(id).team}")`);
    const uniq = [...new Set(rules)];
    return uniq.length ? `Rules involved: ${uniq.join('; ')}.` : '';
  }
}

function key(g, r) {
  return `${g}|${r}`;
}

function normTeam(t) {
  return t ? String(t).trim().toLowerCase() : '';
}

module.exports = { draw, DrawError, shuffle, cryptoRng };
