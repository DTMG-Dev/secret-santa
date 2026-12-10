'use strict';

const { z } = require('zod');

const optional = z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.string().optional());

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    ADMIN1_USERNAME: z.string().trim().min(1, 'ADMIN1_USERNAME is required'),
    ADMIN1_PASSWORD: z.string().min(12, 'ADMIN1_PASSWORD must be at least 12 characters'),
    // Second admin is optional: set both or neither.
    ADMIN2_USERNAME: optional,
    ADMIN2_PASSWORD: optional,
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters (run "npm run gen-secret")'),
    APP_ORIGIN: z.url('APP_ORIGIN must be a URL like https://santa.example.com').transform((u) => u.replace(/\/+$/, '')),
    TRUST_PROXY: z.string().default('0'),
    SESSION_HOURS: z.coerce.number().positive().max(72).default(8),
  })
  .refine((c) => !c.ADMIN2_USERNAME === !c.ADMIN2_PASSWORD, {
    message: 'Set both ADMIN2_USERNAME and ADMIN2_PASSWORD, or leave both empty',
    path: ['ADMIN2_PASSWORD'],
  })
  .refine((c) => !c.ADMIN2_PASSWORD || c.ADMIN2_PASSWORD.length >= 12, {
    message: 'ADMIN2_PASSWORD must be at least 12 characters',
    path: ['ADMIN2_PASSWORD'],
  })
  .refine((c) => !c.ADMIN2_USERNAME || c.ADMIN2_USERNAME.trim() !== c.ADMIN1_USERNAME, {
    message: 'ADMIN2_USERNAME must differ from ADMIN1_USERNAME',
    path: ['ADMIN2_USERNAME'],
  });

function loadConfig(env = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => ` - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${msg}`);
  }
  const c = parsed.data;
  const tp = c.TRUST_PROXY;
  return {
    env: c.NODE_ENV,
    isProd: c.NODE_ENV === 'production',
    port: c.PORT,
    mongoUri: c.MONGODB_URI,
    admins: [
      { username: c.ADMIN1_USERNAME, password: c.ADMIN1_PASSWORD },
      ...(c.ADMIN2_USERNAME ? [{ username: c.ADMIN2_USERNAME.trim(), password: c.ADMIN2_PASSWORD }] : []),
    ],
    jwtSecret: c.JWT_SECRET,
    appOrigin: c.APP_ORIGIN,
    trustProxy: /^\d+$/.test(tp) ? Number(tp) : tp === 'true',
    sessionHours: c.SESSION_HOURS,
  };
}

module.exports = { loadConfig };
