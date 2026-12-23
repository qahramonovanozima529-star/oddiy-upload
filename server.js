require('dotenv').config({ quiet: true });

const app = require('./src/app');
const { connectDatabase, disconnectDatabase } = require('./src/config/db');

const port = Number(process.env.PORT) || 5000;

const server = app.listen(port, (error) => {
  if (error) {
    console.error(`[server] Failed to start: ${error.message}`);
    process.exit(1);
  }
  console.log(`[server] Running at http://localhost:${port}`);
  connectDatabase(process.env.MONGODB_URI);
});

let shuttingDown = false;

const shutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] ${signal} received, shutting down`);
  server.close();
  await disconnectDatabase();
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
