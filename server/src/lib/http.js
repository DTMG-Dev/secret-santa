'use strict';

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.expose = true;
    if (details) this.details = details;
  }
}

const badRequest = (m, d) => new HttpError(400, m, d);
const notFound = (m = 'Not found') => new HttpError(404, m);
const conflict = (m, d) => new HttpError(409, m, d);

module.exports = { HttpError, badRequest, notFound, conflict };
