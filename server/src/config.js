'use strict';

const { z } = require('zod');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  ADMIN_USERNAME: z.string().trim().min(1, 'ADMIN_USERNAME is required'),
  ADMIN_PASSWORD: z.string().min(12, 'ADMIN_PASSWORD must be at least 12 characters'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters (run "npm run gen-secret")'),
  APP_ORIGIN: z.url('APP_ORIGIN must be a URL like https://santa.example.com').transform((u) => u.replace(/\/+$/, '')),
  TRUST_PROXY: z.string().default('0'),
  SESSION_HOURS: z.coerce.number().positive().max(72).default(8),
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
    admin: { username: c.ADMIN_USERNAME, password: c.ADMIN_PASSWORD },
    jwtSecret: c.JWT_SECRET,
    appOrigin: c.APP_ORIGIN,
    trustProxy: /^\d+$/.test(tp) ? Number(tp) : tp === 'true',
    sessionHours: c.SESSION_HOURS,
  };
}

module.exports = { loadConfig };
