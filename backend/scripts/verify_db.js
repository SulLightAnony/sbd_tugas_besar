const fs = require('fs');
const path = require('path');
const { pool } = require('../src/config/db');

const INIT_SCHEMA_PATH = path.resolve(__dirname, '../../database/init_schema.sql');

const EXPECTED_TABLES = [
  'mahasiswa',
  'semester',
  'mata_kuliah',
  'skala_ip',
  'peserta_kelas',
  'tugas',
  'pengumpulan_tugas',
  'notifikasi',
  'konten_forum',
  'upvote_forum',
  'reputasi_mahasiswa',
  'pertemuan',
  'pengajuan_presensi',
  'log_validasi_presensi',
];

const EXPECTED_SEQUENCES = [
  'seq_peserta_kelas',
  'seq_tugas',
  'seq_pengumpulan_tugas',
  'seq_notifikasi',
  'seq_konten_forum',
  'seq_upvote_forum',
  'seq_pertemuan',
  'seq_pengajuan_presensi',
  'seq_log_validasi',
];

const EXPECTED_VIEWS = [
  'vw_dashboard_tugas_mahasiswa',
  'vw_rekap_presensi_per_mk',
  'vw_transkrip_ips_semester',
  'vw_papan_peringkat_mahasiswa',
];

const EXPECTED_FUNCTIONS = [
  'fn_konversi_mutu',
  'fn_hitung_ips',
  'fn_sisa_kuota_presensi',
];

const EXPECTED_PROCEDURES = [
  'sp_generate_reminder_tugas',
  'sp_validasi_presensi',
  'sp_tetapkan_jawaban_terbaik',
];

const EXPECTED_TRIGGERS = [
  'trg_konversi_nilai_peserta',
  'trg_status_pengumpulan_tugas',
  'trg_cegah_self_vote',
  'trg_update_reputasi_konten',
  'trg_update_reputasi_upvote',
  'trg_validasi_lupa_presensi',
];

function checkList(label, actual, expected) {
  const actualSet = new Set(actual);
  const missing = expected.filter((item) => !actualSet.has(item));
  const extra = actual.filter((item) => !expected.includes(item));
  if (missing.length > 0 || extra.length > 0) {
    console.error(`  [FAIL] ${label}: missing=${JSON.stringify(missing)}, extra=${JSON.stringify(extra)}`);
    return false;
  }
  console.log(`  [PASS] ${label}: ${actual.length}/${expected.length} verified`);
  return true;
}

async function expectError(client, label, sql, params = []) {
  await client.query('BEGIN');
  try {
    await client.query(sql, params);
    await client.query('ROLLBACK');
    console.error(`  [FAIL] ${label}: expected an error, but query succeeded`);
    return false;
  } catch (err) {
    await client.query('ROLLBACK');
    console.log(`  [PASS] ${label}: [${err.code}] ${err.message}`);
    return true;
  }
}

async function run() {
  let allPassed = true;
  const client = await pool.connect();

  try {
    console.log('=== 1. Executing database/init_schema.sql ===');
    const initSql = fs.readFileSync(INIT_SCHEMA_PATH, 'utf8');
    await client.query(initSql);
    console.log('  [PASS] init_schema.sql executed with zero errors');

    console.log('\n=== 2. Verifying Schema Objects ===');
    const tablesRes = await client.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name`
    );
    allPassed = checkList('Tables', tablesRes.rows.map((r) => r.table_name), EXPECTED_TABLES) && allPassed;

    const seqRes = await client.query(
      `SELECT sequence_name FROM information_schema.sequences
       WHERE sequence_schema = 'public'
       ORDER BY sequence_name`
    );
    allPassed = checkList('Sequences', seqRes.rows.map((r) => r.sequence_name), EXPECTED_SEQUENCES) && allPassed;

    const viewsRes = await client.query(
      `SELECT table_name FROM information_schema.views
       WHERE table_schema = 'public'
       ORDER BY table_name`
    );
    allPassed = checkList('Views', viewsRes.rows.map((r) => r.table_name), EXPECTED_VIEWS) && allPassed;

    const fnRes = await client.query(
      `SELECT p.proname
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND p.prokind = 'f'
         AND p.proname LIKE 'fn_%'
         AND p.proname NOT LIKE 'fn_trg_%'
       ORDER BY p.proname`
    );
    allPassed = checkList('Functions', fnRes.rows.map((r) => r.proname), EXPECTED_FUNCTIONS) && allPassed;

    const spRes = await client.query(
      `SELECT p.proname
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.prokind = 'p'
       ORDER BY p.proname`
    );
    allPassed = checkList('Procedures', spRes.rows.map((r) => r.proname), EXPECTED_PROCEDURES) && allPassed;

    const trgRes = await client.query(
      `SELECT DISTINCT trigger_name
       FROM information_schema.triggers
       WHERE trigger_schema = 'public'
       ORDER BY trigger_name`
    );
    allPassed = checkList('Triggers', trgRes.rows.map((r) => r.trigger_name), EXPECTED_TRIGGERS) && allPassed;

    // Confirm peserta_kelas does NOT have bobot_mutu (3NF check)
    const bobotCol = await client.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'peserta_kelas' AND column_name = 'bobot_mutu'`
    );
    if (bobotCol.rowCount === 0) {
      console.log('  [PASS] 3NF check: peserta_kelas has NO bobot_mutu column');
    } else {
      console.error('  [FAIL] 3NF check: peserta_kelas unexpectedly has bobot_mutu column');
      allPassed = false;
    }

    console.log('\n=== 3. Verifying Seed Data & Views ===');
    const ipsRes = await client.query(
      `SELECT nim, nama_lengkap, semester_ke, total_sks, ips
       FROM vw_transkrip_ips_semester
       ORDER BY ips DESC, nama_lengkap ASC`
    );
    console.table(ipsRes.rows);

    const expectedIps = {
      '251524088': '4.00', // Sulthan
      '251524074': '3.81', // Lunaraya
      '251524080': '3.50', // Najla
      '251524081': '2.50', // Nesya
    };
    for (const row of ipsRes.rows) {
      if (expectedIps[row.nim] !== String(row.ips)) {
        console.error(`  [FAIL] IPS mismatch for ${row.nama_lengkap} (${row.nim}): expected ${expectedIps[row.nim]}, got ${row.ips}`);
        allPassed = false;
      } else {
        console.log(`  [PASS] IPS ${row.nama_lengkap} (${row.nim}): ${row.ips}`);
      }
    }

    // Verify reminder_h1 deduplication (Lunaraya done -> 3 reminders: Najla, Nesya, Sulthan)
    const notifRes = await client.query(
      `SELECT COUNT(*)::INT AS cnt FROM notifikasi WHERE jenis_notifikasi = 'reminder_h1'`
    );
    if (notifRes.rows[0].cnt === 3) {
      console.log(`  [PASS] H-1 reminder deduplication: ${notifRes.rows[0].cnt} unique rows (Lunaraya skipped, 3 pending notified)`);
    } else {
      console.error(`  [FAIL] H-1 reminder count expected 3, got ${notifRes.rows[0].cnt}`);
      allPassed = false;
    }

    // Verify vw_dashboard_tugas_mahasiswa strict peserta_kelas join = 10 rows
    const dashCountRes = await client.query(`SELECT COUNT(*)::INT AS cnt FROM vw_dashboard_tugas_mahasiswa`);
    if (dashCountRes.rows[0].cnt === 10) {
      console.log(`  [PASS] vw_dashboard_tugas_mahasiswa row count: 10 (8 SBD + 2 Jarkom)`);
    } else {
      console.error(`  [FAIL] vw_dashboard_tugas_mahasiswa expected 10 rows, got ${dashCountRes.rows[0].cnt}`);
      allPassed = false;
    }

    // Verify status_prestasi labels
    const prestRes = await client.query(
      `SELECT nim, ips, status_prestasi FROM vw_transkrip_ips_semester ORDER BY ips DESC`
    );
    const expectedPrest = {
      '251524088': 'Sangat Memuaskan',
      '251524074': 'Sangat Memuaskan',
      '251524080': 'Sangat Memuaskan',
      '251524081': 'Cukup',
    };
    for (const r of prestRes.rows) {
      if (expectedPrest[r.nim] !== r.status_prestasi) {
        console.error(`  [FAIL] status_prestasi mismatch for ${r.nim}: expected ${expectedPrest[r.nim]}, got ${r.status_prestasi}`);
        allPassed = false;
      } else {
        console.log(`  [PASS] status_prestasi ${r.nim} (${r.ips}): ${r.status_prestasi}`);
      }
    }

    // Verify aligned reputation points & NULL badges
    const repRes = await client.query(
      `SELECT nim, poin_keaktifan, poin_kepercayaan, poin_viralitas, gelar_keaktifan, gelar_kepercayaan, gelar_viralitas
       FROM vw_papan_peringkat_mahasiswa ORDER BY nim`
    );
    const expectedRep = {
      '251524074': [2, 0, 0],
      '251524080': [5, 10, 3],
      '251524081': [5, 0, 6],
      '251524088': [1, 0, 0],
    };
    for (const r of repRes.rows) {
      const [ek, ep, ev] = expectedRep[r.nim];
      const badgesNull = r.gelar_keaktifan === null && r.gelar_kepercayaan === null && r.gelar_viralitas === null;
      if (r.poin_keaktifan === ek && r.poin_kepercayaan === ep && r.poin_viralitas === ev && badgesNull) {
        console.log(`  [PASS] Reputasi ${r.nim}: keaktifan=${ek}, kepercayaan=${ep}, viralitas=${ev}, badges=NULL`);
      } else {
        console.error(`  [FAIL] Reputasi mismatch for ${r.nim}:`, r);
        allPassed = false;
      }
    }

    console.log('\n=== 4. Running Negative Database Enforcement Checks ===');
    allPassed = (await expectError(
      client,
      'fn_konversi_mutu(105) out of range',
      `SELECT * FROM fn_konversi_mutu(105)`
    )) && allPassed;

    allPassed = (await expectError(
      client,
      'Duplicate email (uq_mahasiswa_email)',
      `INSERT INTO mahasiswa (nim, nama_lengkap, email, angkatan, kelas)
       VALUES ('251524099', 'Test Duplicate', 'lunaraya.hudaya@polban.ac.id', 2025, '2C')`
    )) && allPassed;

    allPassed = (await expectError(
      client,
      '2nd active semester (uq_semester_aktif_tunggal)',
      `UPDATE semester SET is_active = TRUE WHERE kode_semester = '20252'`
    )) && allPassed;

    allPassed = (await expectError(
      client,
      'Self-upvote (trg_cegah_self_vote)',
      `INSERT INTO upvote_forum (id_konten, nim) VALUES (1, '251524074')`
    )) && allPassed;

    allPassed = (await expectError(
      client,
      'Locked submission update (trg_status_pengumpulan_tugas)',
      `UPDATE pengumpulan_tugas SET status_pengerjaan = 'Sedang Dikerjakan'
       WHERE id_tugas = 2 AND nim = '251524088'`
    )) && allPassed;

    allPassed = (await expectError(
      client,
      '4th attendance request for Najla (trg_validasi_lupa_presensi quota)',
      `INSERT INTO pengajuan_presensi (id_pertemuan, nim, waktu_pengajuan, alasan_pengajuan)
       VALUES (5, '251524080', NOW(), 'Test melebihi kuota maksimal 3 kali')`
    )) && allPassed;

    console.log('\n=== VERIFICATION SUMMARY ===');
    if (allPassed) {
      console.log('ALL CHECKS PASSED SUCCESSFULLY.');
    } else {
      console.error('SOME CHECKS FAILED. Review output above.');
      process.exitCode = 1;
    }
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('Fatal verification error:', err.message);
  if (err.code) console.error(`PostgreSQL code: ${err.code}, detail: ${err.detail || '-'}`);
  process.exit(1);
});
