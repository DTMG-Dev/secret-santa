'use strict';

const { z } = require('zod');

/** Decode a 32-byte key given as hex (64 chars) or base64/base64url. */
function key32(name) {
  return z.string().min(1, `${name} is required`).transform((v, ctx) => {
    const s = v.trim();
    const buf = /^[0-9a-fA-F]{64}$/.test(s) ? Buffer.from(s, 'hex') : Buffer.from(s, 'base64');
    if (buf.length !== 32) {
      ctx.addIssue({ code: 'custom', message: `${name} must be 32 bytes (64 hex chars or base64). Run "npm run gen-keys".` });
      return z.NEVER;
    }
    return buf;
  });
}

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    ADMIN_USERNAME: z.string().min(1, 'ADMIN_USERNAME is required'),
    ADMIN_PASSWORD: z.string().optional(),
    ADMIN_PASSWORD_HASH: z.string().optional(),
    TOKEN_HMAC_KEY: key32('TOKEN_HMAC_KEY'),
    TOKEN_ENC_KEY: key32('TOKEN_ENC_KEY'),
    APP_ORIGIN: z.url('APP_ORIGIN must be a URL like https://santa.example.com').transform((u) => u.replace(/\/+$/, '')),
    TRUST_PROXY: z.string().default('1'),
    SESSION_HOURS: z.coerce.number().positive().max(72).default(8),
  })
  .refine((c) => c.ADMIN_PASSWORD || c.ADMIN_PASSWORD_HASH, {
    message: 'Set ADMIN_PASSWORD (min 12 chars) or ADMIN_PASSWORD_HASH (bcrypt)',
    path: ['ADMIN_PASSWORD'],
  })
  .refine((c) => !c.ADMIN_PASSWORD || c.ADMIN_PASSWORD.length >= 12, {
    message: 'ADMIN_PASSWORD must be at least 12 characters',
    path: ['ADMIN_PASSWORD'],
  });

function loadConfig(env = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => ` - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${msg}`);
  }
  const c = parsed.data;
  if (c.TOKEN_HMAC_KEY.equals(c.TOKEN_ENC_KEY)) {
    throw new Error('Invalid environment configuration:\n - TOKEN_HMAC_KEY and TOKEN_ENC_KEY must be different');
  }
  const tp = c.TRUST_PROXY;
  return {
    env: c.NODE_ENV,
    isProd: c.NODE_ENV === 'production',
    port: c.PORT,
    mongoUri: c.MONGODB_URI,
    jwtSecret: c.JWT_SECRET,
    admin: { username: c.ADMIN_USERNAME, password: c.ADMIN_PASSWORD, passwordHash: c.ADMIN_PASSWORD_HASH },
    tokenKeys: { hmacKey: c.TOKEN_HMAC_KEY, encKey: c.TOKEN_ENC_KEY },
    appOrigin: c.APP_ORIGIN,
    trustProxy: /^\d+$/.test(tp) ? Number(tp) : tp === 'true' ? true : tp === 'false' ? false : tp,
    sessionHours: c.SESSION_HOURS,
  };
}

module.exports = { loadConfig };
