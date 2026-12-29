const express = require('express');
const { pool } = require('../config/db');

const router = express.Router();

// GET /api/akademik/mahasiswa - List all students + active semester PJ courses
router.get('/mahasiswa', async (_req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT
        m.nim,
        m.nama_lengkap,
        m.email,
        m.angkatan,
        m.kelas,
        m.waktu_dibuat,
        COALESCE(
          JSON_AGG(
            JSON_BUILD_OBJECT(
              'kode_mk', mk.kode_mk,
              'nama_mk', mk.nama_mk,
              'kode_semester', pk.kode_semester
            ) ORDER BY mk.kode_mk
          ) FILTER (WHERE pk.peran_kelas = 'PJ' AND s.is_active = TRUE),
          '[]'::json
        ) AS pj_courses
      FROM mahasiswa m
      LEFT JOIN peserta_kelas pk ON pk.nim = m.nim
      LEFT JOIN semester s ON s.kode_semester = pk.kode_semester AND s.is_active = TRUE
      LEFT JOIN mata_kuliah mk ON mk.kode_mk = pk.kode_mk
      GROUP BY m.nim, m.nama_lengkap, m.email, m.angkatan, m.kelas, m.waktu_dibuat
      ORDER BY m.nim ASC
    `);

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/akademik/mahasiswa - Create new student (DB enforces uq_mahasiswa_email & CHECK)
router.post('/mahasiswa', async (req, res, next) => {
  try {
    const { nim, nama_lengkap, email, angkatan, kelas } = req.body;
    const result = await pool.query(
      `INSERT INTO mahasiswa (nim, nama_lengkap, email, angkatan, kelas)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [nim, nama_lengkap, email, angkatan, kelas]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// GET /api/akademik/semester - List all semesters ordered by kode_semester DESC
router.get('/semester', async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT kode_semester, tahun_ajaran, semester_ke, tanggal_mulai, tanggal_selesai, is_active
       FROM semester
       ORDER BY kode_semester DESC`
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/akademik/semester - Insert new semester
router.post('/semester', async (req, res, next) => {
  try {
    const {
      kode_semester,
      tahun_ajaran,
      semester_ke,
      tanggal_mulai,
      tanggal_selesai,
      is_active = false,
    } = req.body;

    const result = await pool.query(
      `INSERT INTO semester (kode_semester, tahun_ajaran, semester_ke, tanggal_mulai, tanggal_selesai, is_active)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [kode_semester, tahun_ajaran, semester_ke, tanggal_mulai, tanggal_selesai, is_active]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/akademik/semester/:kode_semester/status
// Direct update unless ?exclusive=true (allows testing uq_semester_aktif_tunggal)
router.patch('/semester/:kode_semester/status', async (req, res, next) => {
  const { kode_semester } = req.params;
  const { is_active } = req.body;
  const exclusive = req.query.exclusive === 'true';

  if (exclusive && is_active === true) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const exists = await client.query(
        'SELECT kode_semester FROM semester WHERE kode_semester = $1',
        [kode_semester]
      );
      if (exists.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          success: false,
          message: `Semester ${kode_semester} tidak ditemukan.`,
          pgCode: null,
          constraint: null,
          detail: null,
        });
      }

      await client.query(
        'UPDATE semester SET is_active = FALSE WHERE kode_semester <> $1 AND is_active = TRUE',
        [kode_semester]
      );
      const updated = await client.query(
        'UPDATE semester SET is_active = TRUE WHERE kode_semester = $1 RETURNING *',
        [kode_semester]
      );
      await client.query('COMMIT');
      return res.json({ success: true, data: updated.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK');
      return next(err);
    } finally {
      client.release();
    }
  }

  try {
    const result = await pool.query(
      'UPDATE semester SET is_active = $1 WHERE kode_semester = $2 RETURNING *',
      [is_active, kode_semester]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: `Semester ${kode_semester} tidak ditemukan.`,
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

// GET /api/akademik/mata-kuliah - List all courses ordered by kode_mk
router.get('/mata-kuliah', async (_req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT kode_mk, nama_mk, sks, jenis_mk FROM mata_kuliah ORDER BY kode_mk ASC'
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/akademik/mata-kuliah - Create new course
router.post('/mata-kuliah', async (req, res, next) => {
  try {
    const { kode_mk, nama_mk, sks, jenis_mk } = req.body;
    const result = await pool.query(
      `INSERT INTO mata_kuliah (kode_mk, nama_mk, sks, jenis_mk)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [kode_mk, nama_mk, sks, jenis_mk]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// GET /api/akademik/skala-ip - List all skala_ip rows ordered by bobot_mutu DESC
router.get('/skala-ip', async (_req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT huruf_mutu, nilai_min, nilai_max, bobot_mutu FROM skala_ip ORDER BY bobot_mutu DESC'
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/akademik/konversi-mutu?nilai=... - Execute fn_konversi_mutu directly
router.get('/konversi-mutu', async (req, res, next) => {
  try {
    const nilaiParam = req.query.nilai === '' || req.query.nilai === undefined ? null : req.query.nilai;
    const result = await pool.query(
      'SELECT * FROM fn_konversi_mutu($1::NUMERIC)',
      [nilaiParam]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// GET /api/akademik/peserta-kelas?kode_semester=...&nim=...
router.get('/peserta-kelas', async (req, res, next) => {
  try {
    const { kode_semester, nim, kode_mk } = req.query;
    const conditions = [];
    const params = [];

    if (kode_semester) {
      params.push(kode_semester);
      conditions.push(`pk.kode_semester = $${params.length}`);
    }
    if (nim) {
      params.push(nim);
      conditions.push(`pk.nim = $${params.length}`);
    }
    if (kode_mk) {
      params.push(kode_mk);
      conditions.push(`pk.kode_mk = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT
        pk.id_peserta,
        pk.nim,
        m.nama_lengkap,
        pk.kode_mk,
        mk.nama_mk,
        mk.sks,
        mk.jenis_mk,
        pk.kode_semester,
        s.tahun_ajaran,
        s.semester_ke,
        pk.peran_kelas,
        pk.nilai_angka,
        pk.huruf_mutu,
        si.bobot_mutu
      FROM peserta_kelas pk
      JOIN mahasiswa m ON m.nim = pk.nim
      JOIN mata_kuliah mk ON mk.kode_mk = pk.kode_mk
      JOIN semester s ON s.kode_semester = pk.kode_semester
      LEFT JOIN skala_ip si ON pk.huruf_mutu = si.huruf_mutu
      ${whereClause}
      ORDER BY pk.kode_semester DESC, pk.kode_mk ASC, pk.nim ASC`,
      params
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/akademik/peserta-kelas - Enroll student (trigger auto-fills huruf_mutu)
router.post('/peserta-kelas', async (req, res, next) => {
  try {
    const {
      nim,
      kode_mk,
      kode_semester,
      peran_kelas = 'Reguler',
      nilai_angka,
    } = req.body;

    const normalizedNilai = nilai_angka === '' || nilai_angka === undefined ? null : nilai_angka;

    const inserted = await pool.query(
      `INSERT INTO peserta_kelas (nim, kode_mk, kode_semester, peran_kelas, nilai_angka)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id_peserta`,
      [nim, kode_mk, kode_semester, peran_kelas, normalizedNilai]
    );

    const detail = await pool.query(
      `SELECT
        pk.id_peserta,
        pk.nim,
        m.nama_lengkap,
        pk.kode_mk,
        mk.nama_mk,
        mk.sks,
        pk.kode_semester,
        pk.peran_kelas,
        pk.nilai_angka,
        pk.huruf_mutu,
        si.bobot_mutu
      FROM peserta_kelas pk
      JOIN mahasiswa m ON m.nim = pk.nim
      JOIN mata_kuliah mk ON mk.kode_mk = pk.kode_mk
      LEFT JOIN skala_ip si ON pk.huruf_mutu = si.huruf_mutu
      WHERE pk.id_peserta = $1`,
      [inserted.rows[0].id_peserta]
    );

    res.status(201).json({ success: true, data: detail.rows[0] });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/akademik/peserta-kelas/:id_peserta/nilai - Update nilai_angka (trigger updates huruf_mutu)
router.patch('/peserta-kelas/:id_peserta/nilai', async (req, res, next) => {
  try {
    const { id_peserta } = req.params;
    const { nilai_angka } = req.body;
    const normalizedNilai = nilai_angka === '' || nilai_angka === undefined ? null : nilai_angka;

    const updated = await pool.query(
      `UPDATE peserta_kelas
       SET nilai_angka = $1
       WHERE id_peserta = $2
       RETURNING id_peserta`,
      [normalizedNilai, id_peserta]
    );

    if (updated.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: `Peserta kelas dengan ID ${id_peserta} tidak ditemukan.`,
        pgCode: null,
        constraint: null,
        detail: null,
      });
    }

    const detail = await pool.query(
      `SELECT
        pk.id_peserta,
        pk.nim,
        m.nama_lengkap,
        pk.kode_mk,
        mk.nama_mk,
        mk.sks,
        pk.kode_semester,
        pk.peran_kelas,
        pk.nilai_angka,
        pk.huruf_mutu,
        si.bobot_mutu
      FROM peserta_kelas pk
      JOIN mahasiswa m ON m.nim = pk.nim
      JOIN mata_kuliah mk ON mk.kode_mk = pk.kode_mk
      LEFT JOIN skala_ip si ON pk.huruf_mutu = si.huruf_mutu
      WHERE pk.id_peserta = $1`,
      [id_peserta]
    );

    return res.json({ success: true, data: detail.rows[0] });
  } catch (err) {
    return next(err);
  }
});

// GET /api/akademik/transkrip?kode_semester=...&nim=...
router.get('/transkrip', async (req, res, next) => {
  try {
    const { kode_semester, nim } = req.query;
    const conditions = [];
    const params = [];

    if (kode_semester) {
      params.push(kode_semester);
      conditions.push(`kode_semester = $${params.length}`);
    }
    if (nim) {
      params.push(nim);
      conditions.push(`nim = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT
        nim,
        nama_lengkap,
        angkatan,
        kelas,
        kode_semester,
        tahun_ajaran,
        semester_ke,
        is_active,
        total_mk,
        total_sks,
        sks_dinilai,
        ips,
        status_prestasi
      FROM vw_transkrip_ips_semester
      ${whereClause}
      ORDER BY kode_semester DESC, ips DESC, nama_lengkap ASC`,
      params
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/akademik/ips?nim=...&kode_semester=...
router.get('/ips', async (req, res, next) => {
  try {
    const { nim, kode_semester } = req.query;
    const result = await pool.query(
      'SELECT fn_hitung_ips($1, $2) AS ips',
      [nim, kode_semester]
    );
    res.json({
      success: true,
      data: {
        nim: nim || null,
        kode_semester: kode_semester || null,
        ips: result.rows[0].ips,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
