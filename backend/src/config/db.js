const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'db_akademik_kelas',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

function formatPgError(err) {
  return {
    success: false,
    message: err.message || 'Terjadi kesalahan pada basis data.',
    pgCode: err.code || null,
    constraint: err.constraint || null,
    detail: err.detail || null,
  };
}

async function testConnection() {
  const client = await pool.connect();
  try {
    const res = await client.query('SELECT current_database() AS database, version() AS version, NOW() AS server_time');
    return res.rows[0];
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  formatPgError,
  testConnection,
};
