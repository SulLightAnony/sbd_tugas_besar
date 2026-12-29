const express = require('express');
const { pool } = require('../config/db');

const router = express.Router();

// GET /api/forum/konten?kode_mk=...&include_deleted=false
router.get('/konten', async (req, res, next) => {
  try {
    const { kode_mk } = req.query;
    const includeDeleted = req.query.include_deleted === 'true';

    const conditions = [];
    const params = [];

    if (!includeDeleted) {
      conditions.push('kf.is_deleted = FALSE');
    }
    if (kode_mk) {
      params.push(kode_mk);
      conditions.push(`kf.kode_mk = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT
        kf.id_konten,
        kf.kode_mk,
        mk.nama_mk,
        kf.id_konten_induk,
        kf.nim,
        m.nama_lengkap,
        kf.tipe_konten,
        kf.judul_diskusi,
        kf.isi_konten,
        kf.is_helpful,
        kf.is_deleted,
        kf.waktu_dibuat,
        kf.waktu_diubah,
        COUNT(u.id_upvote)::INT AS jumlah_upvote,
        COALESCE(ARRAY_AGG(u.nim) FILTER (WHERE u.nim IS NOT NULL), '{}') AS upvoter_nims
      FROM konten_forum kf
      JOIN mahasiswa m ON m.nim = kf.nim
      JOIN mata_kuliah mk ON mk.kode_mk = kf.kode_mk
      LEFT JOIN upvote_forum u ON u.id_konten = kf.id_konten
      ${whereClause}
      GROUP BY
        kf.id_konten,
        kf.kode_mk,
        mk.nama_mk,
        kf.id_konten_induk,
        kf.nim,
        m.nama_lengkap,
        kf.tipe_konten,
        kf.judul_diskusi,
        kf.isi_konten,
        kf.is_helpful,
        kf.is_deleted,
        kf.waktu_dibuat,
        kf.waktu_diubah
      ORDER BY kf.waktu_dibuat ASC, kf.id_konten ASC`,
      params
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/forum/konten - Insert question, answer, or comment
router.post('/konten', async (req, res, next) => {
  try {
    const {
      kode_mk,
      id_konten_induk,
      nim,
      tipe_konten,
      judul_diskusi,
      isi_konten,
    } = req.body;

    const normalizedInduk =
      id_konten_induk === '' || id_konten_induk === undefined ? null : id_konten_induk;
    const normalizedJudul =
      tipe_konten === 'Jawaban' || tipe_konten === 'Komentar'
        ? null
        : judul_diskusi === '' || judul_diskusi === undefined
          ? null
          : judul_diskusi;

    const result = await pool.query(
      `INSERT INTO konten_forum (kode_mk, id_konten_induk, nim, tipe_konten, judul_diskusi, isi_konten)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [kode_mk, normalizedInduk, nim, tipe_konten, normalizedJudul, isi_konten]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/forum/konten/:id_konten/soft-delete
router.patch('/konten/:id_konten/soft-delete', async (req, res, next) => {
  try {
    const { id_konten } = req.params;
    const result = await pool.query(
      `UPDATE konten_forum
       SET is_deleted = TRUE, waktu_diubah = NOW()
       WHERE id_konten = $1
       RETURNING *`,
      [id_konten]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: `Konten forum dengan ID ${id_konten} tidak ditemukan.`,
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

// POST /api/forum/upvote - Let trg_cegah_self_vote & uq_upvote_konten_nim enforce rules
router.post('/upvote', async (req, res, next) => {
  try {
    const { id_konten, nim } = req.body;
    const result = await pool.query(
      `INSERT INTO upvote_forum (id_konten, nim)
       VALUES ($1, $2)
       RETURNING *`,
      [id_konten, nim]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/forum/upvote - Remove upvote (trigger recalculates viralitas points)
router.delete('/upvote', async (req, res, next) => {
  try {
    const id_konten = req.body?.id_konten ?? req.query?.id_konten;
    const nim = req.body?.nim ?? req.query?.nim;

    const result = await pool.query(
      `DELETE FROM upvote_forum
       WHERE id_konten = $1 AND nim = $2
       RETURNING *`,
      [id_konten, nim]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Upvote tidak ditemukan.',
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

// POST /api/forum/jawaban-terbaik - Execute CALL sp_tetapkan_jawaban_terbaik(...)
router.post('/jawaban-terbaik', async (req, res, next) => {
  try {
    const { id_pertanyaan, id_jawaban, nim_penanya } = req.body;
    await pool.query(
      'CALL sp_tetapkan_jawaban_terbaik($1::INT, $2::INT, $3::VARCHAR)',
      [id_pertanyaan, id_jawaban, nim_penanya]
    );

    const updated = await pool.query(
      `SELECT id_konten, id_konten_induk, nim, is_helpful, waktu_diubah
       FROM konten_forum
       WHERE id_konten = $1`,
      [id_jawaban]
    );

    res.json({
      success: true,
      message: 'Jawaban terbaik berhasil ditetapkan.',
      data: updated.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/forum/leaderboard
router.get('/leaderboard', async (_req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT
        v.nim,
        v.nama_lengkap,
        v.kelas,
        COALESCE(r.total_kontribusi, 0) AS total_kontribusi,
        v.poin_keaktifan,
        v.peringkat_keaktifan,
        v.gelar_keaktifan,
        COALESCE(r.total_helpful, 0) AS total_helpful,
        v.poin_kepercayaan,
        v.peringkat_kepercayaan,
        v.gelar_kepercayaan,
        COALESCE(r.total_upvote, 0) AS total_upvote,
        v.poin_viralitas,
        v.peringkat_viralitas,
        v.gelar_viralitas,
        r.waktu_diubah
      FROM vw_papan_peringkat_mahasiswa v
      LEFT JOIN reputasi_mahasiswa r ON r.nim = v.nim
      ORDER BY v.peringkat_keaktifan ASC, v.nim ASC
    `);

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
