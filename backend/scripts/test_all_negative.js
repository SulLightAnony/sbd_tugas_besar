const BASE_URL = process.env.API_BASE_URL || 'http://localhost:5001/api';

async function api(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body };
}

function check(cond, label, res) {
  if (cond) {
    console.log(`  [PASS] ${label} (HTTP ${res.status}, pgCode=${res.body?.pgCode}, msg="${res.body?.message}")`);
    return true;
  }
  console.error(`  [FAIL] ${label} -> HTTP ${res.status} ${JSON.stringify(res.body)}`);
  return false;
}

async function run() {
  let ok = true;

  const health = await api('/health');
  if (health.status !== 200) {
    console.error('Database not connected. Aborting negative-test sweep.');
    process.exit(1);
  }
  await api('/system/reset-demo', { method: 'POST' });

  console.log('=== Full Negative-Test Sweep (11 Cases) ===');

  const r1 = await api('/akademik/konversi-mutu?nilai=105');
  ok = check(r1.status === 400 && r1.body?.message === 'Nilai harus berada di rentang 0-100', '1. fn_konversi_mutu(105)', r1) && ok;

  const r2 = await api('/akademik/mahasiswa', {
    method: 'POST',
    body: JSON.stringify({ nim: '251524099', nama_lengkap: 'Dup', email: 'lunaraya.hudaya@polban.ac.id', angkatan: 2025, kelas: '2C' }),
  });
  ok = check((r2.status === 400 || r2.status === 409) && r2.body?.constraint === 'uq_mahasiswa_email', '2. Duplicate email (uq_mahasiswa_email)', r2) && ok;

  const r3 = await api('/akademik/semester/20252/status', {
    method: 'PATCH',
    body: JSON.stringify({ is_active: true }),
  });
  ok = check((r3.status === 400 || r3.status === 409) && r3.body?.constraint === 'uq_semester_aktif_tunggal', '3. 2nd active semester (uq_semester_aktif_tunggal)', r3) && ok;

  const r4 = await api('/tugas/2/pengumpulan', {
    method: 'POST',
    body: JSON.stringify({ nim: '251524088', status_pengerjaan: 'Sedang Dikerjakan' }),
  });
  ok = check(r4.status === 400 && /terkunci/i.test(r4.body?.message || ''), '4. Locked submission update (is_locked)', r4) && ok;

  const newTask = await api('/tugas', {
    method: 'POST',
    body: JSON.stringify({
      kode_mk: '25TI2106',
      kode_semester: '20261',
      judul_tugas: 'Tugas AL Test Enrollment',
      deskripsi_tugas: 'Uji trigger enrollment',
      tenggat_waktu: '2027-01-10 23:59:00',
      batas_toleransi_hari: 7,
    }),
  });
  const r5 = await api(`/tugas/${newTask.body?.data?.id_tugas}/pengumpulan`, {
    method: 'POST',
    body: JSON.stringify({ nim: '251524088', status_pengerjaan: 'Selesai' }),
  });
  ok = check(r5.status === 400 && /tidak terdaftar/i.test(r5.body?.message || ''), '5. Task submission for unenrolled course', r5) && ok;

  const r6 = await api('/forum/upvote', {
    method: 'POST',
    body: JSON.stringify({ id_konten: 2, nim: '251524080' }),
  });
  ok = check(r6.status === 400 && r6.body?.message === 'Mahasiswa dilarang memberikan upvote pada konten milik sendiri', '6. Self-upvote (trg_cegah_self_vote)', r6) && ok;

  const r7 = await api('/forum/jawaban-terbaik', {
    method: 'POST',
    body: JSON.stringify({ id_pertanyaan: 1, id_jawaban: 2, nim_penanya: '251524081' }),
  });
  ok = check(r7.status === 400 && r7.body?.pgCode === 'P0001', '7. Best answer by non-owner', r7) && ok;

  const r8 = await api('/presensi/pengajuan', {
    method: 'POST',
    body: JSON.stringify({ id_pertemuan: 4, nim: '251524080', waktu_pengajuan: '2026-12-03 14:00:00', alasan_pengajuan: 'Test kuota' }),
  });
  ok = check(r8.status === 400 && /kuota/i.test(r8.body?.message || ''), '8. 4th attendance request for Najla (quota 3x)', r8) && ok;

  const r9 = await api('/presensi/pengajuan', {
    method: 'POST',
    body: JSON.stringify({ id_pertemuan: 5, nim: '251524088', waktu_pengajuan: '2026-11-01 10:00:00', alasan_pengajuan: 'Test tanggal beda' }),
  });
  ok = check(r9.status === 400 && /tanggal/i.test(r9.body?.message || ''), '9. Attendance request mismatched date', r9) && ok;

  const pendingReq = await api('/presensi/pengajuan', {
    method: 'POST',
    body: JSON.stringify({ id_pertemuan: 5, nim: '251524088', alasan_pengajuan: 'Sinyal sempat hilang' }),
  });
  const r10 = await api(`/presensi/pengajuan/${pendingReq.body?.data?.id_pengajuan}/validasi`, {
    method: 'POST',
    body: JSON.stringify({ nim_pj: '251524074', status_baru: 'Ditolak', alasan: '' }),
  });
  ok = check(r10.status === 400 && /alasan penolakan/i.test(r10.body?.message || ''), '10. Reject attendance without reason', r10) && ok;

  const r11 = await api('/presensi/pengajuan/4/validasi', {
    method: 'POST',
    body: JSON.stringify({ nim_pj: '251524074', status_baru: 'Disetujui', alasan: 'Ubah status' }),
  });
  ok = check(r11.status === 400 && /sudah divalidasi/i.test(r11.body?.message || ''), '11. Re-validate final attendance request', r11) && ok;

  const reset = await api('/system/reset-demo', { method: 'POST' });
  ok = check(reset.status === 200 && reset.body?.success === true, 'Final Reset Demo DB', reset) && ok;

  if (!ok) process.exit(1);
  console.log('\nALL 11 NEGATIVE TESTS PASSED.');
}

run().catch((err) => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
