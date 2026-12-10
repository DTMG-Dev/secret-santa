'use strict';

const { parse } = require('csv-parse/sync');

/** Escape one CSV cell; neutralise spreadsheet formula injection. */
function cell(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(header, rows) {
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

/**
 * Parse "name,email,team" CSV text. A header row is detected and skipped when
 * its first cell is "name". Returns [{name,email,team}].
 */
function parseParticipantsCsv(text) {
  const records = parse(text, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  });
  if (records.length && /^name$/i.test(records[0][0] || '')) records.shift();
  return records
    .map(([name = '', email = '', team = '']) => ({ name, email, team }))
    .filter((r) => r.name && !r.name.startsWith('#'));
}

/** One name per line; blank lines and lines starting with # are ignored. */
function parseNameLines(text) {
  return String(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((name) => ({ name, email: '', team: '' }));
}

module.exports = { toCsv, parseParticipantsCsv, parseNameLines, cell };
