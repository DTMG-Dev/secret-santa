'use strict';

const { Types } = require('mongoose');
const { Participant, Rule, Assignment } = require('../src/models');
const { runDraw } = require('../src/services/drawService');
const { issueToken } = require('../src/lib/tokens');
const { testConfig, q } = require('./helpers');

afterEach(() => jest.restoreAllMocks());

const keys = testConfig().tokenKeys;

function setup(n = 12) {
  const people = Array.from({ length: n }, (_, i) => ({
    _id: new Types.ObjectId(),
    name: `P${i}`,
    team: '',
    ...issueToken(keys),
  }));
  const snapshot = JSON.stringify(people);
  const event = {
    _id: new Types.ObjectId(),
    options: { noMutual: true, avoidSameTeam: false },
    drawn: false,
    drawLocked: false,
    drawLog: [],
    save: jest.fn(async () => event),
  };
  const fixed = { type: 'fixed', giver: people[0]._id, receiver: people[n - 1]._id };
  jest.spyOn(Participant, 'find').mockReturnValue(q(people));
  jest.spyOn(Rule, 'find').mockReturnValue(q([fixed]));
  jest.spyOn(Assignment, 'deleteMany').mockResolvedValue({});
  const inserted = [];
  jest.spyOn(Assignment, 'insertMany').mockImplementation(async (docs) => inserted.push(docs));
  // Any write to participants during a draw would be a bug.
  const writes = ['updateOne', 'updateMany', 'bulkWrite', 'insertMany', 'deleteMany', 'replaceOne', 'findOneAndUpdate'].map((m) =>
    jest.spyOn(Participant, m).mockImplementation(() => {
      throw new Error(`Participant.${m} must not be called by a draw`);
    })
  );
  return { people, snapshot, event, inserted, writes, fixed };
}

test('tokens (and all participant data) are stable across re-draws', async () => {
  const { people, snapshot, event, inserted, writes, fixed } = setup();
  await runDraw(event);
  await runDraw(event);
  await runDraw(event);

  expect(JSON.stringify(people)).toBe(snapshot);
  writes.forEach((w) => expect(w).not.toHaveBeenCalled());
  expect(inserted).toHaveLength(3);
  for (const docs of inserted) {
    const fx = docs.find((d) => String(d.giver) === String(fixed.giver));
    expect(String(fx.receiver)).toBe(String(fixed.receiver));
  }
  expect(event.drawn).toBe(true);
  expect(event.drawLog).toHaveLength(3);
});

test('a locked draw cannot be re-run', async () => {
  const { event } = setup();
  event.drawLocked = true;
  await expect(runDraw(event)).rejects.toMatchObject({ status: 409 });
});

test('impossible rules surface as a 409 with named conflicts', async () => {
  const { event, people } = setup(4);
  jest.spyOn(Rule, 'find').mockReturnValue(
    q(people.slice(1).map((p) => ({ type: 'exclusion', giver: people[0]._id, receiver: p._id, twoWay: false })))
  );
  await expect(runDraw(event)).rejects.toMatchObject({
    status: 409,
    details: { conflicts: [expect.stringMatching(/P0 has nobody/)] },
  });
});
