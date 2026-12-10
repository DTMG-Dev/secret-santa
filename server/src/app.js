'use strict';

const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { noStore, requireSameOrigin } = require('./middleware/security');
const { notFoundApi, errorHandler } = require('./middleware/errors');
const { apiRoutes } = require('./routes/api');

const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../../client/dist/client/browser');

function createApp(config, { clientDist = process.env.CLIENT_DIST || DEFAULT_CLIENT_DIST, storeFor } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          // Angular injects component styles at runtime.
          'style-src': ["'self'", "'unsafe-inline'"],
          'img-src': ["'self'", 'data:'],
          'connect-src': ["'self'"],
          'object-src': ["'none'"],
          'frame-ancestors': ["'none'"],
          'upgrade-insecure-requests': config.isProd ? [] : null,
        },
      },
      referrerPolicy: { policy: 'no-referrer' },
      hsts: config.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
    })
  );

  // ---- API (same origin as the UI; no CORS) ---------------------------------
  const api = express.Router();
  api.use(noStore);
  api.use(express.json({ limit: '16kb' }));
  api.use(cookieParser());
  api.use(requireSameOrigin(config.appOrigin));
  api.use(apiRoutes(config, { storeFor }));
  api.use(notFoundApi);
  app.use('/api', api);

  // ---- Angular SPA ----------------------------------------------------------
  // clientDist = null: API only (on Vercel the UI is served by the CDN).
  const indexHtml = clientDist ? path.join(clientDist, 'index.html') : null;
  if (indexHtml && fs.existsSync(indexHtml)) {
    app.use(
      express.static(clientDist, {
        index: false,
        setHeaders(res, file) {
          // Angular emits content-hashed file names; everything else is no-store.
          if (/-[A-Za-z0-9_-]{8,}\.(js|css|woff2?)$/.test(path.basename(file))) {
            res.set('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.set('Cache-Control', 'no-store');
          }
        },
      })
    );
    app.get('/{*splat}', noStore, (req, res) => res.sendFile(indexHtml));
  } else {
    app.get('/', (req, res) => res.type('text').send('API is running. Build the client (see README) to serve the UI.'));
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
