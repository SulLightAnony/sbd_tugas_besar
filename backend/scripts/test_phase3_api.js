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
    console.error('Database not connected. Aborting Phase 3 API tests.');
    process.exit(1);
  }

  const reset = await api('/system/reset-demo', { method: 'POST' });
  ok = assert(reset.status === 200 && reset.body?.success === true, 'POST /api/system/reset-demo') && ok;

  console.log('\n=== 1. Module C: Forum Diskusi, Upvote & Reputasi ===');

  const konten = await api('/forum/konten?kode_mk=25TI2104');
  const a2 = konten.body?.data?.find((k) => k.id_konten === 2);
  const a3 = konten.body?.data?.find((k) => k.id_konten === 3);
  ok = assert(
    konten.status === 200 && konten.body?.data?.length === 4 && a2?.jumlah_upvote === 1 && a3?.jumlah_upvote === 2 && Array.isArray(a3?.upvoter_nims),
    'GET /api/forum/konten?kode_mk=25TI2104 (4 rows + upvote counts)',
    `a2=${a2?.jumlah_upvote}, a3=${a3?.jumlah_upvote}`
  ) && ok;

  const lbBefore = await api('/forum/leaderboard');
  const lunarayaBefore = lbBefore.body?.data?.find((r) => r.nim === '251524074');
  const najlaBefore = lbBefore.body?.data?.find((r) => r.nim === '251524080');
  const nesyaBefore = lbBefore.body?.data?.find((r) => r.nim === '251524081');
  const sulthanBefore = lbBefore.body?.data?.find((r) => r.nim === '251524088');
  ok = assert(
    lbBefore.status === 200 &&
      lbBefore.body?.data?.length === 4 &&
      lunarayaBefore?.poin_keaktifan === 2 && lunarayaBefore?.poin_kepercayaan === 0 && lunarayaBefore?.poin_viralitas === 0 &&
      najlaBefore?.poin_keaktifan === 5 && najlaBefore?.poin_kepercayaan === 10 && najlaBefore?.poin_viralitas === 3 &&
      nesyaBefore?.poin_keaktifan === 5 && nesyaBefore?.poin_kepercayaan === 0 && nesyaBefore?.poin_viralitas === 6 &&
      sulthanBefore?.poin_keaktifan === 1 && sulthanBefore?.poin_kepercayaan === 0 && sulthanBefore?.poin_viralitas === 0,
    'GET /api/forum/leaderboard aligned weights (L:2/0/0, Nj:5/10/3, Ns:5/0/6, S:1/0/0)',
    JSON.stringify({
      L: [lunarayaBefore?.poin_keaktifan, lunarayaBefore?.poin_kepercayaan, lunarayaBefore?.poin_viralitas],
      Nj: [najlaBefore?.poin_keaktifan, najlaBefore?.poin_kepercayaan, najlaBefore?.poin_viralitas],
      Ns: [nesyaBefore?.poin_keaktifan, nesyaBefore?.poin_kepercayaan, nesyaBefore?.poin_viralitas],
      S: [sulthanBefore?.poin_keaktifan, sulthanBefore?.poin_kepercayaan, sulthanBefore?.poin_viralitas],
    })
  ) && ok;

  // Self-vote (Najla on her answer id_konten=2)
  const selfVote = await api('/forum/upvote', {
    method: 'POST',
    body: JSON.stringify({ id_konten: 2, nim: '251524080' }),
  });
  ok = assert(
    selfVote.status === 400 &&
      selfVote.body?.message === 'Mahasiswa dilarang memberikan upvote pada konten milik sendiri',
    'POST /api/forum/upvote self-vote -> HTTP 400 exact PG error',
    JSON.stringify(selfVote.body)
  ) && ok;

  // Switch best answer from Najla (2) to Nesya (3) by Lunaraya (251524074)
  const switchBest = await api('/forum/jawaban-terbaik', {
    method: 'POST',
    body: JSON.stringify({ id_pertanyaan: 1, id_jawaban: 3, nim_penanya: '251524074' }),
  });
  const lbAfterSwitch = await api('/forum/leaderboard');
  const najlaAfter = lbAfterSwitch.body?.data?.find((r) => r.nim === '251524080');
  const nesyaAfter = lbAfterSwitch.body?.data?.find((r) => r.nim === '251524081');
  ok = assert(
    switchBest.status === 200 &&
      najlaAfter?.poin_kepercayaan === 0 &&
      nesyaAfter?.poin_kepercayaan === 10,
    'POST /api/forum/jawaban-terbaik switches Najla 10->0, Nesya 0->10',
    `Najla=${najlaAfter?.poin_kepercayaan}, Nesya=${nesyaAfter?.poin_kepercayaan}`
  ) && ok;

  // Best answer by non-owner (Nesya 251524081)
  const nonOwner = await api('/forum/jawaban-terbaik', {
    method: 'POST',
    body: JSON.stringify({ id_pertanyaan: 1, id_jawaban: 2, nim_penanya: '251524081' }),
  });
  ok = assert(
    nonOwner.status === 400 && nonOwner.body?.pgCode === 'P0001',
    'POST /api/forum/jawaban-terbaik non-owner -> HTTP 400 PG error',
    JSON.stringify(nonOwner.body)
  ) && ok;

  // Delete upvote (Sulthan un-upvotes Nesya's answer id_konten=3: 6 -> 3)
  const delVote = await api('/forum/upvote', {
    method: 'DELETE',
    body: JSON.stringify({ id_konten: 3, nim: '251524088' }),
  });
  const lbAfterDel = await api('/forum/leaderboard');
  const nesyaAfterDel = lbAfterDel.body?.data?.find((r) => r.nim === '251524081');
  ok = assert(
    delVote.status === 200 && nesyaBefore?.poin_viralitas === 6 && nesyaAfterDel?.poin_viralitas === 3,
    'DELETE /api/forum/upvote reduces Nesya poin_viralitas 6 -> 3',
    `Nesya viralitas: ${nesyaBefore?.poin_viralitas} -> ${nesyaAfterDel?.poin_viralitas}`
  ) && ok;

  console.log('\n=== 2. Module D: Pertemuan, Lupa Presensi, Validasi PJ & Audit Log ===');

  const kuotaNajla = await api('/presensi/kuota?nim=251524080&kode_mk=25TI2104&kode_semester=20261');
  ok = assert(
    kuotaNajla.status === 200 && Number(kuotaNajla.body?.data?.sisa_kuota) === 0,
    'GET /api/presensi/kuota (Najla = 0)',
    JSON.stringify(kuotaNajla.body?.data)
  ) && ok;

  const najlaQuotaErr = await api('/presensi/pengajuan', {
    method: 'POST',
    body: JSON.stringify({
      id_pertemuan: 4,
      nim: '251524080',
      waktu_pengajuan: '2026-12-03 14:00:00',
      alasan_pengajuan: 'Test melebihi kuota 3 kali',
    }),
  });
  ok = assert(
    najlaQuotaErr.status === 400 && /kuota/i.test(najlaQuotaErr.body?.message || ''),
    'POST /api/presensi/pengajuan Najla meeting 4 -> quota exceeded error',
    JSON.stringify(najlaQuotaErr.body)
  ) && ok;

  const sulthanDateErr = await api('/presensi/pengajuan', {
    method: 'POST',
    body: JSON.stringify({
      id_pertemuan: 5,
      nim: '251524088',
      waktu_pengajuan: '2026-11-01 10:00:00',
      alasan_pengajuan: 'Test tanggal tidak sesuai',
    }),
  });
  ok = assert(
    sulthanDateErr.status === 400 && /tanggal/i.test(sulthanDateErr.body?.message || ''),
    'POST /api/presensi/pengajuan Sulthan wrong date -> date mismatch error',
    JSON.stringify(sulthanDateErr.body)
  ) && ok;

  const revalErr = await api('/presensi/pengajuan/4/validasi', {
    method: 'POST',
    body: JSON.stringify({
      nim_pj: '251524074',
      status_baru: 'Disetujui',
      alasan: 'Coba ubah status final',
    }),
  });
  ok = assert(
    revalErr.status === 400 && /sudah divalidasi/i.test(revalErr.body?.message || ''),
    'POST /api/presensi/pengajuan/4/validasi final status -> HTTP 400 PG error',
    JSON.stringify(revalErr.body)
  ) && ok;

  const rekap = await api('/presensi/rekap');
  ok = assert(
    rekap.status === 200 &&
      rekap.body?.data?.length === 5 &&
      'pertemuan_ke' in rekap.body.data[0] &&
      'jumlah_menunggu' in rekap.body.data[0] &&
      'jumlah_disetujui' in rekap.body.data[0] &&
      'jumlah_ditolak' in rekap.body.data[0],
    'GET /api/presensi/rekap (5 meetings, jumlah_menunggu/disetujui/ditolak)',
    `count=${rekap.body?.data?.length}`
  ) && ok;

  const logs = await api('/presensi/log');
  ok = assert(
    logs.status === 200 && logs.body?.data?.length === 4 && logs.body.data.every((l) => 'catatan_validasi' in l),
    'GET /api/presensi/log (4 audit rows)',
    `count=${logs.body?.data?.length}`
  ) && ok;

  console.log('\n=== 3. Final Demo Reset ===');
  const finalReset = await api('/system/reset-demo', { method: 'POST' });
  ok = assert(finalReset.status === 200 && finalReset.body?.success === true, 'POST /api/system/reset-demo (cleanup)') && ok;

  console.log('\n=== PHASE 3 API TEST SUMMARY ===');
  if (!ok) {
    console.error('SOME TESTS FAILED.');
    process.exit(1);
  }
  console.log('ALL PHASE 3 API TESTS PASSED.');
}

run().catch((err) => {
  console.error('Fatal test error:', err.message);
  process.exit(1);
});
