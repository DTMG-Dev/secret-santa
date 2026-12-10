'use strict';

/** Validate req[part] with a zod schema and replace it with the parsed value. */
function validate(schema, part = 'body') {
  return (req, res, next) => {
    const parsed = schema.parse(req[part] ?? {});
    if (part === 'query') req.validQuery = parsed;
    else req[part] = parsed;
    next();
  };
}

module.exports = { validate };
