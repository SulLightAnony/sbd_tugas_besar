const express = require('express');
const { pool } = require('../config/db');

const router = express.Router();

// GET /api/tugas/dashboard?nim=...
// Queries vw_dashboard_tugas_mahasiswa directly and formats INTERVAL safely as text + seconds
router.get('/dashboard', async (req, res, next) => {
  try {
    const { nim, kode_mk, kode_semester } = req.query;
    const conditions = [];
    const params = [];

    if (nim) {
      params.push(nim);
      conditions.push(`v.nim = $${params.length}`);
    }
    if (kode_mk) {
      params.push(kode_mk);
      conditions.push(`v.kode_mk = $${params.length}`);
    }
    if (kode_semester) {
      params.push(kode_semester);
      conditions.push(`v.kode_semester = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT
        v.id_tugas,
        v.kode_mk,
        v.nama_mk,
        v.kode_semester,
        v.judul_tugas,
        v.deskripsi_tugas,
        v.tanggal_diberikan,
        v.tenggat_waktu,
        v.batas_toleransi_hari,
        v.nim,
        v.nama_lengkap,
        v.id_pengumpulan,
        v.status_pengerjaan,
        v.waktu_selesai,
        v.status_ketepatan,
        v.durasi_terlambat_menit,
        v.is_locked,
        v.sisa_waktu::TEXT AS sisa_waktu_text,
        EXTRACT(EPOCH FROM v.sisa_waktu)::BIGINT AS sisa_detik
      FROM vw_dashboard_tugas_mahasiswa v
      ${whereClause}
      ORDER BY v.tenggat_waktu ASC, v.id_tugas ASC, v.nim ASC`,
      params
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/tugas/list?include_deleted=false
router.get('/list', async (req, res, next) => {
  try {
    const includeDeleted = req.query.include_deleted === 'true';
    const whereClause = includeDeleted ? '' : 'WHERE t.is_deleted = FALSE';

    const result = await pool.query(
      `SELECT
        t.id_tugas,
        t.kode_mk,
        mk.nama_mk,
        t.kode_semester,
        s.tahun_ajaran,
        s.semester_ke,
        t.judul_tugas,
        t.deskripsi_tugas,
        t.tanggal_diberikan,
        t.tenggat_waktu,
        t.batas_toleransi_hari,
        t.is_deleted,
        t.waktu_dihapus
      FROM tugas t
      JOIN mata_kuliah mk ON mk.kode_mk = t.kode_mk
      JOIN semester s ON s.kode_semester = t.kode_semester
      ${whereClause}
      ORDER BY t.tenggat_waktu ASC, t.id_tugas ASC`
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/tugas - Create new task
router.post('/', async (req, res, next) => {
  try {
    const {
      kode_mk,
      kode_semester,
      judul_tugas,
      deskripsi_tugas,
      tanggal_diberikan,
      tenggat_waktu,
      batas_toleransi_hari,
    } = req.body;

    const normalizedDiberikan =
      tanggal_diberikan === '' || tanggal_diberikan === undefined ? null : tanggal_diberikan;
    const normalizedToleransi =
      batas_toleransi_hari === '' || batas_toleransi_hari === undefined ? null : batas_toleransi_hari;

    const result = await pool.query(
      `INSERT INTO tugas (
        kode_mk,
        kode_semester,
        judul_tugas,
        deskripsi_tugas,
        tanggal_diberikan,
        tenggat_waktu,
        batas_toleransi_hari
      )
      VALUES ($1, $2, $3, $4, COALESCE($5::TIMESTAMP, NOW()), $6, COALESCE($7::SMALLINT, 7))
      RETURNING *`,
      [
        kode_mk,
        kode_semester,
        judul_tugas,
        deskripsi_tugas,
        normalizedDiberikan,
        tenggat_waktu,
        normalizedToleransi,
      ]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tugas/:id_tugas/soft-delete
router.patch('/:id_tugas/soft-delete', async (req, res, next) => {
  try {
    const { id_tugas } = req.params;
    const result = await pool.query(
      `UPDATE tugas
       SET is_deleted = TRUE, waktu_dihapus = NOW()
       WHERE id_tugas = $1
       RETURNING *`,
      [id_tugas]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: `Tugas dengan ID ${id_tugas} tidak ditemukan.`,
        pgCode: null,
        constraint: null,
        detail: null,
      });
    }

    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

// POST /api/tugas/:id_tugas/pengumpulan - Upsert student submission
router.post('/:id_tugas/pengumpulan', async (req, res, next) => {
  try {
    const { id_tugas } = req.params;
    const { nim, status_pengerjaan, waktu_selesai } = req.body;
    const normalizedWaktuSelesai =
      waktu_selesai === '' || waktu_selesai === undefined ? null : waktu_selesai;

    const result = await pool.query(
      `INSERT INTO pengumpulan_tugas (id_tugas, nim, status_pengerjaan, waktu_selesai)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id_tugas, nim)
       DO UPDATE SET
         status_pengerjaan = EXCLUDED.status_pengerjaan,
         waktu_selesai = EXCLUDED.waktu_selesai
       RETURNING *`,
      [id_tugas, nim, status_pengerjaan, normalizedWaktuSelesai]
    );

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// POST /api/tugas/generate-reminder - Execute CALL sp_generate_reminder_tugas()
router.post('/generate-reminder', async (_req, res, next) => {
  try {
    await pool.query('CALL sp_generate_reminder_tugas()');
    const notifs = await pool.query(
      `SELECT id_notifikasi, nim, id_tugas, jenis_notifikasi, judul_notifikasi, isi_notifikasi, is_read, waktu_dibuat
       FROM notifikasi
       ORDER BY waktu_dibuat DESC, id_notifikasi DESC`
    );

    res.json({
      success: true,
      message: 'Prosedur sp_generate_reminder_tugas() berhasil dijalankan.',
      total_notifikasi: notifs.rowCount,
      data: notifs.rows,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/tugas/notifikasi?nim=...
router.get('/notifikasi', async (req, res, next) => {
  try {
    const { nim } = req.query;
    const params = [];
    let whereClause = '';

    if (nim) {
      params.push(nim);
      whereClause = `WHERE nim = $1`;
    }

    const result = await pool.query(
      `SELECT id_notifikasi, nim, id_tugas, jenis_notifikasi, judul_notifikasi, isi_notifikasi, is_read, waktu_dibuat
       FROM notifikasi
       ${whereClause}
       ORDER BY waktu_dibuat DESC, id_notifikasi DESC`,
      params
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tugas/notifikasi/:id_notifikasi/read
router.patch('/notifikasi/:id_notifikasi/read', async (req, res, next) => {
  try {
    const { id_notifikasi } = req.params;
    const result = await pool.query(
      `UPDATE notifikasi
       SET is_read = TRUE
       WHERE id_notifikasi = $1
       RETURNING *`,
      [id_notifikasi]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: `Notifikasi dengan ID ${id_notifikasi} tidak ditemukan.`,
        pgCode: null,
        constraint: null,
        detail: null,
      });
    }

    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
