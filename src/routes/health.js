const { Router } = require('express');
const { isDatabaseConnected, getDatabaseHint } = require('../config/db');

const router = Router();

router.get('/', (req, res) => {
  const connected = isDatabaseConnected();
  res.set('Cache-Control', 'no-store');
  res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'degraded',
    database: connected ? 'connected' : 'disconnected',
    hint: getDatabaseHint(),
    uptimeSeconds: Math.round(process.uptime())
  });
});

module.exports = router;
