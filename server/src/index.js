'use strict';

const { loadConfig } = require('./config');
const { connect, mongoose } = require('./db');
const { createApp } = require('./app');
const { seedAdmin } = require('./services/adminService');
const { getEvent } = require('./services/eventService');
const models = require('./models');

async function main() {
  const config = loadConfig();
  await connect(config.mongoUri);
  await Promise.all(Object.values(models).map((m) => m.syncIndexes()));
  await seedAdmin(config.admin);
  await getEvent();

  const app = createApp(config);
  const server = app.listen(config.port, () => {
    console.log(`Secret Santa listening on port ${config.port} (${config.env})`);
  });

  const shutdown = (sig) => {
    console.log(`${sig} received, shutting down`);
    server.close(() => mongoose.disconnect().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
