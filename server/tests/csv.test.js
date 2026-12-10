'use strict';

const { toCsv, parseParticipantsCsv, parseNameLines } = require('../src/lib/csv');
const { parseFile } = require('../scripts/seed-participants');

test('parses name lines, ignoring blanks and comments', () => {
  expect(parseNameLines('# team\nAlice\n\n  Bob  \n#skip\n').map((p) => p.name)).toEqual(['Alice', 'Bob']);
});

test('parses CSV with or without a header', () => {
  const rows = parseParticipantsCsv('name,email,team\nAlice,a@x.com,Ops\n"Smith, Bob",,Dev\n');
  expect(rows).toEqual([
    { name: 'Alice', email: 'a@x.com', team: 'Ops' },
    { name: 'Smith, Bob', email: '', team: 'Dev' },
  ]);
  expect(parseParticipantsCsv('Carl,c@x.com\n')).toEqual([{ name: 'Carl', email: 'c@x.com', team: '' }]);
});

test('CSV export escapes quotes and neutralises formulas', () => {
  const csv = toCsv(['name'], [['=HYPERLINK("x")'], ['a,b']]);
  expect(csv).toBe('name\r\n"\'=HYPERLINK(""x"")"\r\n"a,b"\r\n');
});

test('seed file parser ignores # lines', () => {
  expect(parseFile('# hi\nAlice\nBob, b@x.com, Ops\n')).toEqual([
    { name: 'Alice', email: '', team: '' },
    { name: 'Bob', email: 'b@x.com', team: 'Ops' },
  ]);
});
