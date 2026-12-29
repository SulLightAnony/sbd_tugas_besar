const path = require('path');
const express = require('express');
const cors = require('cors');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { testConnection } = require('./config/db');
const errorHandler = require('./middleware/errorHandler');
const systemRoutes = require('./routes/system.routes');
const akademikRoutes = require('./routes/akademik.routes');
const tugasRoutes = require('./routes/tugas.routes');
const forumRoutes = require('./routes/forum.routes');
const presensiRoutes = require('./routes/presensi.routes');

const app = express();
const PORT = Number(process.env.PORT) || 5001;

app.use(cors());
app.use(express.json());

// Routes
app.use('/api', systemRoutes);
app.use('/api/akademik', akademikRoutes);
app.use('/api/tugas', tugasRoutes);
app.use('/api/forum', forumRoutes);
app.use('/api/presensi', presensiRoutes);

// 404 handler for unknown API routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
    pgCode: null,
    constraint: null,
    detail: null,
  });
});

// PostgreSQL-aware error handler (last middleware)
app.use(errorHandler);

app.listen(PORT, async () => {
  console.log(`[Backend] Server berjalan di http://localhost:${PORT}`);
  try {
    const info = await testConnection();
    console.log(`[PostgreSQL] Terhubung ke database "${info.database}" pada ${info.server_time}`);
  } catch (err) {
    console.error('[PostgreSQL] Gagal terhubung:', err.message);
  }
});
