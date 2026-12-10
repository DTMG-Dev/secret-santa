'use strict';

/**
 * Load participants from a text file: one name per line, blank lines and
 * lines starting with "#" are ignored. Optionally "name, email, team".
 *
 *   npm run seed -- ./participants.txt
 *
 * Existing participants (same name + email) are skipped, so it is safe to re-run.
 */

const fs = require('node:fs');
const path = require('node:path');
const { loadConfig } = require('../src/config');
const { connect, mongoose } = require('../src/db');
const { getEvent } = require('../src/services/eventService');
const { createMany } = require('../src/services/participantService');

function parseFile(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [name, email = '', team = ''] = l.split(',').map((s) => s.trim());
      return { name, email: email.toLowerCase(), team };
    })
    .filter((p) => p.name);
}

async function main() {
  // INIT_CWD = where `npm run` was invoked, so relative paths work from the repo root too.
  const file = path.resolve(process.env.INIT_CWD || process.cwd(), process.argv[2] || 'participants.txt');
  if (!fs.existsSync(file)) throw new Error(`File not found: ${file}`);
  const people = parseFile(fs.readFileSync(file, 'utf8'));
  if (!people.length) throw new Error('No names found in file.');

  const config = loadConfig();
  await connect(config.mongoUri);
  const event = await getEvent();
  const { added, skipped } = await createMany(event, people, config.tokenKeys);
  console.log(`Added ${added} participant(s).`);
  if (skipped.length) console.log(`Skipped ${skipped.length} already present: ${skipped.join(', ')}`);
  await mongoose.disconnect();
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { parseFile };
