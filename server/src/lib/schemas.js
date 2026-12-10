'use strict';

const { z } = require('zod');

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const name = z.string().trim().min(1, 'Name is required').max(100);
const email = z.union([z.literal(''), z.email('Invalid email').max(200)]).default('');
const team = z.string().trim().max(80).default('');

const login = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
});

const eventUpdate = z
  .object({
    name: z.string().trim().min(1).max(120),
    budget: z.string().trim().max(60),
    exchangeDate: z.union([z.iso.date(), z.iso.datetime(), z.null()]),
    message: z.string().trim().max(1000),
  })
  .partial()
  .strict();

const options = z
  .object({ noMutual: z.boolean(), avoidSameTeam: z.boolean() })
  .partial()
  .strict();

const participantCreate = z.object({ name, email: z.preprocess(trimStr, email), team }).strict();
const participantUpdate = z
  .object({ name, email: z.preprocess(trimStr, email), team: z.string().trim().max(80) })
  .partial()
  .strict();

const bulk = z
  .object({
    format: z.enum(['lines', 'csv']),
    text: z.string().max(200_000),
  })
  .strict();

const rule = z
  .object({
    type: z.enum(['exclusion', 'fixed']),
    giver: objectId,
    receiver: objectId,
    twoWay: z.boolean().default(false),
  })
  .strict()
  .refine((r) => r.giver !== r.receiver, { message: 'Giver and receiver must be different people', path: ['receiver'] });

const unlock = z.object({ confirm: z.literal('UNLOCK') }).strict();
const idParam = z.object({ id: objectId });

function trimStr(v) {
  return typeof v === 'string' ? v.trim() : v;
}

module.exports = { objectId, login, eventUpdate, options, participantCreate, participantUpdate, bulk, rule, unlock, idParam };
