'use strict';

/** No caching anywhere sensitive: API responses and the SPA shell. */
function noStore(req, res, next) {
  res.set('Cache-Control', 'no-store, max-age=0');
  res.set('Pragma', 'no-cache');
  next();
}

/**
 * CSRF defence for cookie-authenticated requests: state-changing requests must
 * come from our own origin (in addition to SameSite=Strict cookies).
 */
function requireSameOrigin(appOrigin) {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    const referer = req.get('referer');
    const src = origin || (referer ? safeOrigin(referer) : null);
    // Allow same host as the request (covers dev proxy) or the configured origin.
    const selfOrigin = `${req.protocol}://${req.get('host')}`;
    if (src && (src === appOrigin || src === selfOrigin)) return next();
    return res.status(403).json({ error: 'Forbidden' });
  };
}

function safeOrigin(u) {
  try {
    return new URL(u).origin;
  } catch {
    return null;
  }
}

module.exports = { noStore, requireSameOrigin };
