'use strict';

// Prints a fresh random JWT_SECRET for .env
const crypto = require('node:crypto');

console.log(`JWT_SECRET=${crypto.randomBytes(48).toString('base64url')}`);
