'use strict';

const { loadConfig } = require('./config');
const { connect, mongoose } = require('./db');
const { createApp } = require('./app');
const { SantaUser } = require('./models/SantaUser');

async function main() {
  const config = loadConfig();
  await connect(config.mongoUri);
  // Creates the unique partial index on santaKey (and on email) if missing.
  await SantaUser.syncIndexes();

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
