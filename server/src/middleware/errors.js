'use strict';

function notFoundApi(req, res) {
  res.status(404).json({ error: 'Not found' });
}

/** Never leak stack traces or internal messages to the client. */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
  if (err && err.expose && err.status) {
    return res.status(err.status).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
  console.error('[error]', err && err.stack ? err.stack : err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
}

module.exports = { notFoundApi, errorHandler };
