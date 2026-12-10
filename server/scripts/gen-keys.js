'use strict';

// Prints fresh random secrets for .env
const crypto = require('node:crypto');

console.log(`JWT_SECRET=${crypto.randomBytes(48).toString('base64url')}`);
console.log(`TOKEN_HMAC_KEY=${crypto.randomBytes(32).toString('base64')}`);
console.log(`TOKEN_ENC_KEY=${crypto.randomBytes(32).toString('base64')}`);
