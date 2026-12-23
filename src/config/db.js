const mongoose = require('mongoose');

const INITIAL_RETRY_MS = 2000;
const MAX_RETRY_MS = 30000;

const options = {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  maxPoolSize: 10
};

mongoose.set('bufferCommands', false);

let retryTimer = null;
let stopped = false;
let hint = 'Connecting to MongoDB...';

const describeFailure = (message) => {
  if (/auth/i.test(message)) return 'Authentication failed. Check the username and password in MONGODB_URI.';
  if (/ENOTFOUND|querySrv|EBADNAME/i.test(message)) return 'Cluster host not found. Check the host in MONGODB_URI.';
  if (/whitelist|IP|Server selection|timed out/i.test(message)) {
    return 'Cannot reach the cluster. Check your Atlas Network Access IP list and your internet connection.';
  }
  return 'Could not connect. Check the server logs for details.';
};

const connectDatabase = async (uri, delay = INITIAL_RETRY_MS) => {
  if (stopped) return;

  if (!uri) {
    hint = 'MONGODB_URI is missing. Add it to the .env file and restart the server.';
    console.error(`[mongodb] ${hint}`);
    return;
  }

  if (uri.includes('YOUR_CLUSTER_HOST')) {
    hint = 'Replace YOUR_CLUSTER_HOST in .env with your Atlas cluster host, then restart the server.';
    console.error(`[mongodb] ${hint}`);
    return;
  }

  try {
    await mongoose.connect(uri, options);
    hint = '';
  } catch (error) {
    hint = describeFailure(error.message);
    console.error(`[mongodb] Connection failed: ${error.message}`);
    console.error(`[mongodb] Retrying in ${delay / 1000}s`);
    retryTimer = setTimeout(() => connectDatabase(uri, Math.min(delay * 2, MAX_RETRY_MS)), delay);
  }
};

const disconnectDatabase = async () => {
  stopped = true;
  clearTimeout(retryTimer);
  await mongoose.disconnect().catch((error) => console.error(`[mongodb] ${error.message}`));
};

const isDatabaseConnected = () => mongoose.connection.readyState === 1;

const getDatabaseHint = () => (isDatabaseConnected() ? '' : hint || 'Connection lost. Reconnecting...');

mongoose.connection.on('connected', () => console.log('[mongodb] Connected'));
mongoose.connection.on('disconnected', () => console.warn('[mongodb] Disconnected'));
mongoose.connection.on('reconnected', () => console.log('[mongodb] Reconnected'));
mongoose.connection.on('error', (error) => console.error(`[mongodb] ${error.message}`));

module.exports = { connectDatabase, disconnectDatabase, isDatabaseConnected, getDatabaseHint };
