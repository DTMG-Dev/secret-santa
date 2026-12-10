'use strict';

/**
 * Bulk-register people from a JSON file:
 *   [{ "name": "...", "email": "...", "funnyTitle": "...", "guessQuote": "..." }, ...]
 *
 *   node --env-file=.env scripts/import-users.js people.json [--db secret-santa] [--dry-run]
 *
 * People whose email is already registered are skipped (never overwritten), so
 * it is safe to run twice. --fill-extras also gives those people the file's
 * funnyTitle / guessQuote where they have none yet (nothing else is touched).
 * --db picks the database name in MONGODB_URI.
 * Keep the JSON file out of the repo: it holds colleagues' emails.
 */
const fs = require('node:fs');
const mongoose = require('mongoose');
const { z } = require('zod');
const { SantaUser } = require('../src/models/SantaUser');

const Person = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  funnyTitle: z.string().trim().max(100).optional(),
  guessQuote: z.string().trim().max(500).optional(),
});

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  const dbIdx = args.indexOf('--db');
  const dryRun = args.includes('--dry-run');
  const fillExtras = args.includes('--fill-extras');
  if (!file) throw new Error('Usage: import-users.js <people.json> [--db name] [--dry-run] [--fill-extras]');
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');

  const people = z.array(Person).parse(JSON.parse(fs.readFileSync(file, 'utf8')));
  const emails = people.map((p) => p.email);
  const dupes = emails.filter((e, i) => emails.indexOf(e) !== i);
  if (dupes.length) throw new Error(`Duplicate emails in file: ${[...new Set(dupes)].join(', ')}`);

  const uri = new URL(process.env.MONGODB_URI);
  if (dbIdx !== -1) uri.pathname = '/' + args[dbIdx + 1];
  await mongoose.connect(uri.toString());
  try {
    const db = mongoose.connection.db.databaseName;
    const before = await SantaUser.countDocuments();
    const existing = new Set((await SantaUser.find({ email: { $in: emails } }, { email: 1 }).lean()).map((u) => u.email));
    const fresh = people.filter((p) => !existing.has(p.email));
    console.log(`Database "${db}": ${before} people now; ${fresh.length} to add, ${existing.size} already registered.`);
    if (dryRun) return console.log('Dry run: nothing written.');
    if (fresh.length) await SantaUser.insertMany(fresh, { ordered: false });
    if (fillExtras) {
      let filled = 0;
      for (const p of people.filter((x) => existing.has(x.email))) {
        for (const k of ['funnyTitle', 'guessQuote']) {
          if (!p[k]) continue;
          const r = await SantaUser.updateOne({ email: p.email, [k]: { $in: [null, ''] } }, { $set: { [k]: p[k] } });
          filled += r.modifiedCount;
        }
      }
      console.log(`Filled ${filled} missing funnyTitle/guessQuote values on already-registered people.`);
    }
    console.log(`Added ${fresh.length}. Database "${db}" now has ${await SantaUser.countDocuments()} people.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
