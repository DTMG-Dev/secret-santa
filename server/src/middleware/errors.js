'use strict';

const { ZodError } = require('zod');

function notFoundApi(req, res) {
  res.status(404).json({ error: 'Not found' });
}

/** Never leak stack traces or internal messages. */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Invalid input',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
  if (err && err.expose && err.status && err.status < 500) {
    return res.status(err.status).json({ error: err.message, ...(err.details ? { details: err.details } : {}) });
  }
  if (err && err.code === 11000) return res.status(409).json({ error: 'Duplicate value' });
  console.error('[error]', err && err.stack ? err.stack : err);
  res.status(500).json({ error: 'Something went wrong' });
}

module.exports = { notFoundApi, errorHandler };
