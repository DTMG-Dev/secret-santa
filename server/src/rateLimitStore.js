'use strict';

const { mongoose } = require('./db');

const COLLECTION = 'rate_limits';

/**
 * express-rate-limit store kept in MongoDB, so limits hold across serverless
 * instances (on Vercel every instance has its own memory). One document per
 * key: { _id: "<prefix><key>", hits, resetAt }. A TTL index removes expired
 * windows. Each update is a single atomic findOneAndUpdate.
 */
class MongoRateLimitStore {
  /** @param {string} prefix unique per limiter, e.g. "login:" */
  constructor(prefix) {
    this.prefix = prefix;
    this.localKeys = false;
    this.windowMs = 15 * 60 * 1000;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  get col() {
    return mongoose.connection.collection(COLLECTION);
  }

  static async ensureIndexes() {
    await mongoose.connection.collection(COLLECTION).createIndex({ resetAt: 1 }, { expireAfterSeconds: 0, name: 'ttl' });
  }

  async increment(key) {
    const now = new Date();
    const fresh = new Date(now.getTime() + this.windowMs);
    const active = { $gt: ['$resetAt', now] };
    const update = [
      {
        $set: {
          hits: { $cond: [active, { $add: ['$hits', 1] }, 1] },
          resetAt: { $cond: [active, '$resetAt', fresh] },
        },
      },
    ];
    for (let attempt = 0; ; attempt++) {
      try {
        const doc = await this.col.findOneAndUpdate({ _id: this.prefix + key }, update, {
          upsert: true,
          returnDocument: 'after',
        });
        return { totalHits: doc.hits, resetTime: doc.resetAt };
      } catch (err) {
        // Two first requests for the same key can race on the upsert; retry once.
        if (err && err.code === 11000 && attempt === 0) continue;
        throw err;
      }
    }
  }

  async decrement(key) {
    await this.col.updateOne({ _id: this.prefix + key, resetAt: { $gt: new Date() }, hits: { $gt: 0 } }, { $inc: { hits: -1 } });
  }

  async resetKey(key) {
    await this.col.deleteOne({ _id: this.prefix + key });
  }

  async get(key) {
    const doc = await this.col.findOne({ _id: this.prefix + key, resetAt: { $gt: new Date() } });
    return doc ? { totalHits: doc.hits, resetTime: doc.resetAt } : undefined;
  }
}

module.exports = { MongoRateLimitStore };
