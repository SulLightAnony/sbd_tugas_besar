const fs = require('fs');
const path = require('path');
const express = require('express');
const { pool, testConnection } = require('../config/db');

const router = express.Router();
const INIT_SCHEMA_PATH = path.resolve(__dirname, '../../../database/init_schema.sql');

// GET /api/health
router.get('/health', async (_req, res, next) => {
  try {
    const info = await testConnection();
    res.json({
      success: true,
      database: 'connected',
      dbName: info.database,
      serverTime: info.server_time,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/system/reset-demo
router.post('/system/reset-demo', async (_req, res, next) => {
  const client = await pool.connect();
  try {
    const sql = fs.readFileSync(INIT_SCHEMA_PATH, 'utf8');
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    res.json({
      success: true,
      message: 'Database demo berhasil direset menggunakan database/init_schema.sql.',
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
