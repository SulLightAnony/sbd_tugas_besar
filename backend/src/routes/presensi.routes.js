const express = require('express');
const { pool } = require('../config/db');

const router = express.Router();

// GET /api/presensi/pertemuan?kode_mk=...&kode_semester=...
router.get('/pertemuan', async (req, res, next) => {
  try {
    const { kode_mk, kode_semester } = req.query;
    const conditions = [];
    const params = [];

    if (kode_mk) {
      params.push(kode_mk);
      conditions.push(`p.kode_mk = $${params.length}`);
    }
    if (kode_semester) {
      params.push(kode_semester);
      conditions.push(`p.kode_semester = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT
        p.id_pertemuan,
        p.kode_mk,
        mk.nama_mk,
        p.kode_semester,
        p.pertemuan_ke,
        p.tanggal_pertemuan,
        p.topik
      FROM pertemuan p
      JOIN mata_kuliah mk ON mk.kode_mk = p.kode_mk
      ${whereClause}
      ORDER BY p.tanggal_pertemuan DESC, p.pertemuan_ke DESC`,
      params
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/presensi/pertemuan
router.post('/pertemuan', async (req, res, next) => {
  try {
    const { kode_mk, kode_semester, pertemuan_ke, tanggal_pertemuan, topik } = req.body;
    const result = await pool.query(
      `INSERT INTO pertemuan (kode_mk, kode_semester, pertemuan_ke, tanggal_pertemuan, topik)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [kode_mk, kode_semester, pertemuan_ke, tanggal_pertemuan, topik]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// GET /api/presensi/kuota?nim=...&kode_mk=...&kode_semester=...
router.get('/kuota', async (req, res, next) => {
  try {
    const { nim, kode_mk, kode_semester } = req.query;
    const result = await pool.query(
      'SELECT fn_sisa_kuota_presensi($1, $2, $3) AS sisa_kuota',
      [nim, kode_mk, kode_semester]
    );

    res.json({
      success: true,
      data: {
        nim: nim || null,
        kode_mk: kode_mk || null,
        kode_semester: kode_semester || null,
        sisa_kuota: result.rows[0].sisa_kuota,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/presensi/pengajuan?nim=...&status=...&kode_mk=...
router.get('/pengajuan', async (req, res, next) => {
  try {
    const { nim, status, kode_mk } = req.query;
    const conditions = [];
    const params = [];

    if (nim) {
      params.push(nim);
      conditions.push(`pp.nim = $${params.length}`);
    }
    if (status) {
      params.push(status);
      conditions.push(`pp.status_pengajuan = $${params.length}`);
    }
    if (kode_mk) {
      params.push(kode_mk);
      conditions.push(`p.kode_mk = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT
        pp.id_pengajuan,
        pp.id_pertemuan,
        p.kode_mk,
        mk.nama_mk,
        p.kode_semester,
        p.pertemuan_ke,
        p.tanggal_pertemuan,
        p.topik,
        pp.nim,
        m_pemohon.nama_lengkap AS nama_pemohon,
        pp.nim_validator,
        m_val.nama_lengkap AS nama_validator,
        pp.waktu_pengajuan,
        pp.alasan_pengajuan,
        pp.status_pengajuan,
        pp.alasan_penolakan,
        pp.waktu_validasi
      FROM pengajuan_presensi pp
      JOIN pertemuan p ON p.id_pertemuan = pp.id_pertemuan
      JOIN mata_kuliah mk ON mk.kode_mk = p.kode_mk
      JOIN mahasiswa m_pemohon ON m_pemohon.nim = pp.nim
      LEFT JOIN mahasiswa m_val ON m_val.nim = pp.nim_validator
      ${whereClause}
      ORDER BY pp.waktu_pengajuan DESC, pp.id_pengajuan DESC`,
      params
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/presensi/pengajuan - Let trg_validasi_lupa_presensi enforce all rules
router.post('/pengajuan', async (req, res, next) => {
  try {
    const { id_pertemuan, nim, waktu_pengajuan, alasan_pengajuan } = req.body;
    const normalizedWaktu =
      waktu_pengajuan === '' || waktu_pengajuan === undefined ? null : waktu_pengajuan;

    const result = await pool.query(
      `INSERT INTO pengajuan_presensi (id_pertemuan, nim, waktu_pengajuan, alasan_pengajuan)
       VALUES ($1, $2, COALESCE($3::TIMESTAMP, NOW()), $4)
       RETURNING *`,
      [id_pertemuan, nim, normalizedWaktu, alasan_pengajuan]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// POST /api/presensi/pengajuan/:id_pengajuan/validasi - CALL sp_validasi_presensi(...)
router.post('/pengajuan/:id_pengajuan/validasi', async (req, res, next) => {
  try {
    const { id_pengajuan } = req.params;
    const { nim_pj, status_baru, alasan } = req.body;
    const normalizedAlasan = alasan === '' || alasan === undefined ? null : alasan;

    await pool.query(
      'CALL sp_validasi_presensi($1::INT, $2::VARCHAR, $3::VARCHAR, $4::TEXT)',
      [id_pengajuan, nim_pj, status_baru, normalizedAlasan]
    );

    const updated = await pool.query(
      'SELECT * FROM pengajuan_presensi WHERE id_pengajuan = $1',
      [id_pengajuan]
    );

    res.json({
      success: true,
      message: `Pengajuan presensi ID ${id_pengajuan} berhasil divalidasi menjadi '${status_baru}'.`,
      data: updated.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/presensi/rekap
router.get('/rekap', async (_req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT *
      FROM vw_rekap_presensi_per_mk
      ORDER BY kode_semester DESC, kode_mk ASC, pertemuan_ke ASC
    `);

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/presensi/log
router.get('/log', async (_req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT
        l.id_log,
        l.id_pengajuan,
        pp.nim AS nim_mahasiswa,
        l.nim_validator,
        m_val.nama_lengkap AS nama_validator,
        l.status_lama,
        l.status_baru,
        l.waktu_aksi,
        l.catatan_validasi
      FROM log_validasi_presensi l
      JOIN pengajuan_presensi pp ON pp.id_pengajuan = l.id_pengajuan
      JOIN mahasiswa m_val ON m_val.nim = l.nim_validator
      ORDER BY l.waktu_aksi DESC, l.id_log DESC
    `);

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
