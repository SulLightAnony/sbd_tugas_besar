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

function assert(cond, label, detail = '') {
  if (cond) {
    console.log(`  [PASS] ${label}${detail ? ' -> ' + detail : ''}`);
    return true;
  }
  console.error(`  [FAIL] ${label}${detail ? ' -> ' + detail : ''}`);
  return false;
}

async function run() {
  let ok = true;

  console.log('=== 0. Health Check & Demo Reset ===');
  const health = await api('/health');
  ok = assert(health.status === 200 && health.body?.database === 'connected', 'GET /api/health', JSON.stringify(health.body)) && ok;
  if (health.status !== 200) {
    console.error('Database not connected. Aborting Phase 2 API tests.');
    process.exit(1);
  }

  const reset = await api('/system/reset-demo', { method: 'POST' });
  ok = assert(reset.status === 200 && reset.body?.success === true, 'POST /api/system/reset-demo') && ok;

  console.log('\n=== 1. Module A: Akademik, Konversi Nilai & Transkrip IPS ===');

  // Mahasiswa list with PJ courses
  const mhs = await api('/akademik/mahasiswa');
  const lunaraya = mhs.body?.data?.find((m) => m.nim === '251524074');
  ok = assert(
    mhs.status === 200 && mhs.body?.data?.length === 4 && lunaraya?.pj_courses?.some((c) => c.kode_mk === '25TI2104'),
    'GET /api/akademik/mahasiswa (4 students + Lunaraya PJ 25TI2104)',
    JSON.stringify(lunaraya?.pj_courses)
  ) && ok;

  // Transkrip IPS
  const transkrip = await api('/akademik/transkrip');
  const rows = transkrip.body?.data || [];
  ok = assert(
    transkrip.status === 200 && rows.length === 4 && rows.every((r) => Number(r.semester_ke) === 3),
    'GET /api/akademik/transkrip (4 rows, semester_ke = 3)',
    rows.map((r) => `${r.nama_lengkap}:${r.ips}`).join(', ')
  ) && ok;

  // fn_konversi_mutu valid
  const kmOk = await api('/akademik/konversi-mutu?nilai=77.5');
  ok = assert(
    kmOk.status === 200 && kmOk.body?.data?.huruf_mutu === 'AB' && String(kmOk.body?.data?.bobot_mutu) === '3.50',
    'GET /api/akademik/konversi-mutu?nilai=77.5 -> AB / 3.50',
    JSON.stringify(kmOk.body?.data)
  ) && ok;

  // fn_konversi_mutu invalid (105)
  const kmErr = await api('/akademik/konversi-mutu?nilai=105');
  ok = assert(
    kmErr.status === 400 && kmErr.body?.message === 'Nilai harus berada di rentang 0-100',
    'GET /api/akademik/konversi-mutu?nilai=105 -> HTTP 400 exact PG message',
    JSON.stringify(kmErr.body)
  ) && ok;

  // fn_hitung_ips
  const ipsLunaraya = await api('/akademik/ips?nim=251524074&kode_semester=20261');
  ok = assert(
    ipsLunaraya.status === 200 && String(ipsLunaraya.body?.data?.ips) === '3.81',
    'GET /api/akademik/ips (Lunaraya = 3.81)',
    JSON.stringify(ipsLunaraya.body?.data)
  ) && ok;

  // Update Najla's SBD grade from 74 to 83 -> auto-updates huruf_mutu to 'A'
  const pkNajla = await api('/akademik/peserta-kelas?nim=251524080&kode_semester=20261');
  const najlaSbd = pkNajla.body?.data?.find((p) => p.kode_mk === '25TI2104');
  ok = assert(Boolean(najlaSbd), 'Found Najla SBD peserta_kelas row', `id_peserta=${najlaSbd?.id_peserta}, nilai=${najlaSbd?.nilai_angka}, huruf=${najlaSbd?.huruf_mutu}`) && ok;

  if (najlaSbd) {
    const patchNilai = await api(`/akademik/peserta-kelas/${najlaSbd.id_peserta}/nilai`, {
      method: 'PATCH',
      body: JSON.stringify({ nilai_angka: 83 }),
    });
    ok = assert(
      patchNilai.status === 200 &&
        patchNilai.body?.data?.huruf_mutu === 'A' &&
        String(patchNilai.body?.data?.bobot_mutu) === '4.00',
      'PATCH /api/akademik/peserta-kelas/:id/nilai (Najla 74 -> 83 => A / 4.00)',
      JSON.stringify(patchNilai.body?.data)
    ) && ok;
  }

  // Duplicate email violation
  const dupEmail = await api('/akademik/mahasiswa', {
    method: 'POST',
    body: JSON.stringify({
      nim: '251524099',
      nama_lengkap: 'Duplikat Test',
      email: 'lunaraya.hudaya@polban.ac.id',
      angkatan: 2025,
      kelas: '2C',
    }),
  });
  ok = assert(
    (dupEmail.status === 400 || dupEmail.status === 409) && dupEmail.body?.constraint === 'uq_mahasiswa_email',
    'POST /api/akademik/mahasiswa duplicate email -> uq_mahasiswa_email',
    `status=${dupEmail.status}, constraint=${dupEmail.body?.constraint}`
  ) && ok;

  // 2nd active semester violation
  const dupSem = await api('/akademik/semester/20252/status', {
    method: 'PATCH',
    body: JSON.stringify({ is_active: true }),
  });
  ok = assert(
    (dupSem.status === 400 || dupSem.status === 409) && dupSem.body?.constraint === 'uq_semester_aktif_tunggal',
    'PATCH /api/akademik/semester/20252/status {is_active:true} -> uq_semester_aktif_tunggal',
    `status=${dupSem.status}, constraint=${dupSem.body?.constraint}`
  ) && ok;

  console.log('\n=== 2. Module B: Tugas, Pengumpulan & Reminder H-1 ===');

  const dash = await api('/tugas/dashboard?nim=251524074');
  const dashAll = await api('/tugas/dashboard');
  const firstTask = dash.body?.data?.[0];
  ok = assert(
    dash.status === 200 &&
      dashAll.body?.data?.length === 10 &&
      dash.body?.data?.length === 3 &&
      typeof firstTask?.sisa_waktu_text === 'string' &&
      !('sisa_waktu' in firstTask),
    'GET /api/tugas/dashboard (total=10 rows, Lunaraya=3 tasks, string sisa_waktu_text)',
    `total=${dashAll.body?.data?.length}, lunaraya=${dash.body?.data?.length}, sisa_waktu_text="${firstTask?.sisa_waktu_text}"`
  ) && ok;

  const rem1 = await api('/tugas/generate-reminder', { method: 'POST' });
  const rem2 = await api('/tugas/generate-reminder', { method: 'POST' });
  const count1 = rem1.body?.data?.filter((n) => n.jenis_notifikasi === 'reminder_h1').length;
  const count2 = rem2.body?.data?.filter((n) => n.jenis_notifikasi === 'reminder_h1').length;
  ok = assert(
    rem1.status === 200 && rem2.status === 200 && count1 === 3 && count2 === 3,
    'POST /api/tugas/generate-reminder called twice -> deduplicated (3 rows)',
    `call1=${count1}, call2=${count2}`
  ) && ok;

  // Locked submission update (Sulthan 251524088 on task 2)
  const lockedSub = await api('/tugas/2/pengumpulan', {
    method: 'POST',
    body: JSON.stringify({ nim: '251524088', status_pengerjaan: 'Sedang Dikerjakan' }),
  });
  ok = assert(
    lockedSub.status === 400 && lockedSub.body?.pgCode === 'P0001' && /terkunci/i.test(lockedSub.body?.message || ''),
    'POST /api/tugas/2/pengumpulan locked student (251524088) -> HTTP 400 PG trigger error',
    `status=${lockedSub.status}, pgCode=${lockedSub.body?.pgCode}`
  ) && ok;

  const notifList = await api('/tugas/notifikasi?nim=251524080');
  const firstNotif = notifList.body?.data?.[0];
  ok = assert(notifList.status === 200 && Boolean(firstNotif), 'GET /api/tugas/notifikasi?nim=251524080', `count=${notifList.body?.data?.length}`) && ok;
  if (firstNotif) {
    const readRes = await api(`/tugas/notifikasi/${firstNotif.id_notifikasi}/read`, { method: 'PATCH' });
    ok = assert(readRes.status === 200 && readRes.body?.data?.is_read === true, 'PATCH /api/tugas/notifikasi/:id/read') && ok;
  }

  const upsertNew = await api('/tugas/3/pengumpulan', {
    method: 'POST',
    body: JSON.stringify({ nim: '251524080', status_pengerjaan: 'Sedang Dikerjakan' }),
  });
  ok = assert(
    upsertNew.status === 200 && upsertNew.body?.data?.status_pengerjaan === 'Sedang Dikerjakan',
    'POST /api/tugas/3/pengumpulan upsert new row (Najla Task 3 Jarkom)'
  ) && ok;

  const unenrolledTask3 = await api('/tugas/3/pengumpulan', {
    method: 'POST',
    body: JSON.stringify({ nim: '251524088', status_pengerjaan: 'Sedang Dikerjakan' }),
  });
  ok = assert(
    unenrolledTask3.status === 400 && /tidak terdaftar/i.test(unenrolledTask3.body?.message || ''),
    'POST /api/tugas/3/pengumpulan unenrolled student (Sulthan on 25TI2105) -> HTTP 400'
  ) && ok;

  console.log('\n=== 3. Final Demo Reset ===');
  const finalReset = await api('/system/reset-demo', { method: 'POST' });
  ok = assert(finalReset.status === 200 && finalReset.body?.success === true, 'POST /api/system/reset-demo (cleanup)') && ok;

  console.log('\n=== PHASE 2 API TEST SUMMARY ===');
  if (!ok) {
    console.error('SOME TESTS FAILED.');
    process.exit(1);
  }
  console.log('ALL PHASE 2 API TESTS PASSED.');
}

run().catch((err) => {
  console.error('Fatal test error:', err.message);
  process.exit(1);
});
