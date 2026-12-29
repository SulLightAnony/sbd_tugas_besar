import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  History,
  Plus,
  Send,
  Users,
  XCircle,
} from 'lucide-react';
import client from '../api/client';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';
import SqlBadge from '../components/SqlBadge';

const COURSE_COLORS = ['#0d9488', '#1d4ed8', '#b91c1c', '#6d28d9'];

function formatDate(val) {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(val) {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function PresensiPage() {
  const { activeNim, activeUser, isAdmin, students, refreshToken } = useUser();
  const { showSuccess, showPgError } = useToast();

  const [courses, setCourses] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [pertemuan, setPertemuan] = useState([]);
  const [pengajuan, setPengajuan] = useState([]);
  const [rekap, setRekap] = useState([]);
  const [logs, setLogs] = useState([]);
  const [kuotaMap, setKuotaMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const actorNim = isAdmin ? students[0]?.nim || '251524074' : activeNim;

  const [mtForm, setMtForm] = useState({
    kode_mk: '25TI2104',
    kode_semester: '20261',
    pertemuan_ke: '14',
    tanggal_pertemuan: '',
    topik: '',
  });

  const [reqForm, setReqForm] = useState({
    id_pertemuan: '',
    waktu_pengajuan: '',
    alasan_pengajuan: '',
  });

  const [rejectReasons, setRejectReasons] = useState({});

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [mkRes, semRes, ptRes, pjRes, rkRes, lgRes] = await Promise.all([
        client.get('/akademik/mata-kuliah'),
        client.get('/akademik/semester'),
        client.get('/presensi/pertemuan'),
        client.get('/presensi/pengajuan'),
        client.get('/presensi/rekap'),
        client.get('/presensi/log'),
      ]);

      const mkList = Array.isArray(mkRes.data?.data) ? mkRes.data.data : [];
      const semList = Array.isArray(semRes.data?.data) ? semRes.data.data : [];
      const ptList = Array.isArray(ptRes.data?.data) ? ptRes.data.data : [];
      const activeSem = semList.find((s) => s.is_active)?.kode_semester || '20261';

      setCourses(mkList);
      setSemesters(semList);
      setPertemuan(ptList);
      setPengajuan(Array.isArray(pjRes.data?.data) ? pjRes.data.data : []);
      setRekap(Array.isArray(rkRes.data?.data) ? rkRes.data.data : []);
      setLogs(Array.isArray(lgRes.data?.data) ? lgRes.data.data : []);

      if (ptList.length > 0) {
        setReqForm((prev) => ({
          ...prev,
          id_pertemuan: prev.id_pertemuan || String(ptList[0].id_pertemuan),
        }));
      }

      if (actorNim && mkList.length > 0) {
        const quotaResults = await Promise.all(
          mkList.map(async (mk) => {
            const res = await client.get(
              `/presensi/kuota?nim=${encodeURIComponent(actorNim)}&kode_mk=${encodeURIComponent(mk.kode_mk)}&kode_semester=${encodeURIComponent(activeSem)}`
            );
            return [mk.kode_mk, Number(res.data?.data?.sisa_kuota ?? 0)];
          })
        );
        const map = {};
        quotaResults.forEach(([k, v]) => {
          map[k] = v;
        });
        setKuotaMap(map);
      }
    } catch (err) {
      showPgError(err, 'Gagal Memuat Data Presensi');
    } finally {
      setLoading(false);
    }
  }, [actorNim, showPgError]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, refreshToken]);

  const handleCreateMeeting = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await client.post('/presensi/pertemuan', {
        ...mtForm,
        pertemuan_ke: Number(mtForm.pertemuan_ke),
      });
      showSuccess(`Pertemuan ke-${mtForm.pertemuan_ke} berhasil ditambahkan.`);
      setMtForm((p) => ({ ...p, topik: '', tanggal_pertemuan: '' }));
      fetchAll();
    } catch (err) {
      showPgError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await client.post('/presensi/pengajuan', {
        id_pertemuan: Number(reqForm.id_pertemuan),
        nim: actorNim,
        waktu_pengajuan: reqForm.waktu_pengajuan
          ? reqForm.waktu_pengajuan.replace('T', ' ') + ':00'
          : null,
        alasan_pengajuan: reqForm.alasan_pengajuan,
      });
      showSuccess('Pengajuan lupa presensi berhasil dikirim.');
      setReqForm((p) => ({ ...p, waktu_pengajuan: '', alasan_pengajuan: '' }));
      fetchAll();
    } catch (err) {
      showPgError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleValidate = async (idPengajuan, statusBaru) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await client.post(`/presensi/pengajuan/${idPengajuan}/validasi`, {
        nim_pj: actorNim,
        status_baru: statusBaru,
        alasan: rejectReasons[idPengajuan] || '',
      });
      showSuccess(`Pengajuan #${idPengajuan} divalidasi menjadi '${statusBaru}'.`);
      fetchAll();
    } catch (err) {
      showPgError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Title */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ClipboardCheck className="h-6 w-6 text-red-600" />
          Lupa Presensi & Validasi PJ
        </h2>
        <div className="mt-2 flex items-center gap-1.5 flex-wrap">
          <SqlBadge label="fn_sisa_kuota_presensi()" />
          <SqlBadge label="trg_validasi_lupa_presensi" />
          <SqlBadge label="sp_validasi_presensi()" />
          <SqlBadge label="vw_rekap_presensi_per_mk" />
        </div>
      </div>

      {/* P020-Overdose Red Signature Banner (05_forgotten_attendance.png) */}
      <div
        className="rounded-2xl text-white shadow-sm overflow-hidden p-5 sm:p-6 flex items-center justify-between gap-4"
        style={{ background: 'linear-gradient(135deg, #b91c1c, #ef4444)' }}
      >
        <div>
          <span className="inline-block rounded-full bg-white/20 px-3 py-0.5 text-xs font-semibold text-white mb-2">
            Room Aktif Hari Ini
          </span>
          <h3 className="text-lg sm:text-xl font-bold">
            Sistem Pengajuan Lupa Presensi & Audit Validasi PJ
          </h3>
          <p className="text-xs sm:text-sm text-white/80 mt-0.5">
            Maksimal 3 pengajuan aktif per mata kuliah per semester • Wajib diajukan pada tanggal pertemuan yang sama.
          </p>
        </div>
        <ClipboardCheck className="hidden md:block h-14 w-14 text-white/25 shrink-0" aria-hidden="true" />
      </div>

      {/* Quota Gradient Cards per Course (03_courses.png card-gradient) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {courses.map((mk, idx) => {
          const sisa = kuotaMap[mk.kode_mk] ?? 3;
          const bg = sisa === 0 ? '#b91c1c' : COURSE_COLORS[idx % COURSE_COLORS.length];
          return (
            <div
              key={mk.kode_mk}
              className="card-gradient rounded-2xl p-5 text-white shadow-sm"
              style={{ backgroundColor: bg }}
            >
              <div className="relative z-10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                    {mk.kode_mk}
                  </span>
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
                    {mk.jenis_mk}
                  </span>
                </div>
                <h4 className="text-base font-bold leading-snug">{mk.nama_mk}</h4>
                <div className="pt-2 border-t border-white/20 flex items-center justify-between text-xs">
                  <span className="text-white/85 truncate">
                    Kuota {activeUser?.nama_lengkap?.split(' ')[0] || actorNim}
                  </span>
                  <span className="rounded-full bg-white text-slate-900 px-3 py-0.5 font-mono text-xs font-extrabold tabular-nums">
                    {sisa} / 3
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Forms Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Submit Attendance Request */}
        <section className="rounded-2xl bg-white shadow-sm border border-slate-100 p-5 space-y-3.5">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Send className="h-4 w-4 text-red-600" />
            Ajukan Lupa Presensi ({actorNim})
          </h3>
          <form onSubmit={handleSubmitRequest} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pertemuan</label>
              <select
                value={reqForm.id_pertemuan}
                onChange={(e) => setReqForm((p) => ({ ...p, id_pertemuan: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                required
              >
                {pertemuan.map((pt) => (
                  <option key={pt.id_pertemuan} value={pt.id_pertemuan}>
                    #{pt.id_pertemuan} • {pt.kode_mk} P-{pt.pertemuan_ke} ({formatDate(pt.tanggal_pertemuan)}) — {pt.topik}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1 flex-wrap gap-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Simulasi waktu pengajuan (opsional)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const mt = pertemuan.find((p) => String(p.id_pertemuan) === String(reqForm.id_pertemuan));
                      if (mt?.tanggal_pertemuan) {
                        const d = new Date(mt.tanggal_pertemuan);
                        const pad = (n) => String(n).padStart(2, '0');
                        setReqForm((p) => ({
                          ...p,
                          waktu_pengajuan: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00`,
                        }));
                      }
                    }}
                    className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Gunakan tanggal pertemuan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      const pad = (n) => String(n).padStart(2, '0');
                      setReqForm((p) => ({
                        ...p,
                        waktu_pengajuan: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`,
                      }));
                    }}
                    className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Gunakan hari ini
                  </button>
                </div>
              </div>
              <input
                type="datetime-local"
                value={reqForm.waktu_pengajuan}
                onChange={(e) => setReqForm((p) => ({ ...p, waktu_pengajuan: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Kosongkan untuk <code className="font-mono">NOW()</code>. Pilih tanggal berbeda untuk menguji trigger hari yang sama.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alasan Pengajuan</label>
              <textarea
                rows={2}
                value={reqForm.alasan_pengajuan}
                onChange={(e) => setReqForm((p) => ({ ...p, alasan_pengajuan: e.target.value }))}
                placeholder="Misal: Koneksi lab sempat terputus saat presensi..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-[#ef4444] px-4 py-2.5 text-sm font-bold text-white hover:bg-red-600 disabled:opacity-60 shadow-sm transition-colors"
            >
              Kirim Pengajuan Lupa Presensi
            </button>
          </form>
        </section>

        {/* Create Pertemuan */}
        <section className="rounded-2xl bg-white shadow-sm border border-slate-100 p-5 space-y-3.5">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Plus className="h-4 w-4 text-blue-600" />
            Tambah Pertemuan Baru
          </h3>
          <form onSubmit={handleCreateMeeting} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mata Kuliah</label>
                <select
                  value={mtForm.kode_mk}
                  onChange={(e) => setMtForm((p) => ({ ...p, kode_mk: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {courses.map((mk) => (
                    <option key={mk.kode_mk} value={mk.kode_mk}>
                      {mk.kode_mk}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
                <select
                  value={mtForm.kode_semester}
                  onChange={(e) => setMtForm((p) => ({ ...p, kode_semester: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {semesters.map((s) => (
                    <option key={s.kode_semester} value={s.kode_semester}>
                      {s.kode_semester}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pertemuan Ke (1-16)</label>
                <input
                  type="number"
                  min="1"
                  max="16"
                  value={mtForm.pertemuan_ke}
                  onChange={(e) => setMtForm((p) => ({ ...p, pertemuan_ke: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal</label>
                <input
                  type="date"
                  value={mtForm.tanggal_pertemuan}
                  onChange={(e) => setMtForm((p) => ({ ...p, tanggal_pertemuan: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Topik</label>
              <input
                type="text"
                value={mtForm.topik}
                onChange={(e) => setMtForm((p) => ({ ...p, topik: e.target.value }))}
                placeholder="Topik perkuliahan..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                required
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-[#1e293b] px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60 shadow-sm transition-colors"
            >
              Simpan Pertemuan
            </button>
          </form>
        </section>
      </div>

      {/* PJ Validation Panel */}
      <section className="rounded-2xl bg-white shadow-sm border border-slate-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-red-600" />
            <h3 className="text-base font-bold text-slate-900">Daftar Pengajuan & Panel Validasi PJ</h3>
            <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-[#ef4444] px-1.5 text-xs font-bold text-white tabular-nums">
              {pengajuan.length}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Tombol Setujui/Tolak tetap aktif agar validasi <code className="font-mono">sp_validasi_presensi()</code> (status final, non-PJ, alasan kosong) dapat diuji langsung.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-4 py-3 font-semibold">ID</th>
                <th className="px-4 py-3 font-semibold">Pemohon</th>
                <th className="px-4 py-3 font-semibold">Pertemuan</th>
                <th className="px-4 py-3 font-semibold">Alasan</th>
                <th className="px-4 py-3 font-semibold text-center">Status</th>
                <th className="px-4 py-3 font-semibold">Validasi (PJ: {actorNim})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Memuat pengajuan...
                  </td>
                </tr>
              ) : (
                pengajuan.map((p) => (
                  <tr key={p.id_pengajuan} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs">{p.id_pengajuan}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-bold text-slate-900">{p.nama_pemohon}</p>
                      <p className="font-mono text-xs text-slate-500">{p.nim}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-mono font-semibold text-blue-700">{p.kode_mk}</span> P-{p.pertemuan_ke}
                      <div className="text-[11px] text-slate-500">{formatDate(p.tanggal_pertemuan)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs max-w-xs">
                      <p className="text-slate-700">{p.alasan_pengajuan}</p>
                      {p.alasan_penolakan && (
                        <p className="mt-0.5 text-red-600 font-semibold">Ditolak: {p.alasan_penolakan}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                          p.status_pengajuan === 'Disetujui'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status_pengajuan === 'Ditolak'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status_pengajuan}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <input
                          type="text"
                          placeholder="Catatan / alasan tolak"
                          value={rejectReasons[p.id_pengajuan] || ''}
                          onChange={(e) =>
                            setRejectReasons((prev) => ({
                              ...prev,
                              [p.id_pengajuan]: e.target.value,
                            }))
                          }
                          className="w-36 rounded-full border border-slate-300 px-3 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleValidate(p.id_pengajuan, 'Disetujui')}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => handleValidate(p.id_pengajuan, 'Ditolak')}
                          className="inline-flex items-center gap-1 rounded-full bg-[#ef4444] px-3 py-1 text-xs font-semibold text-white hover:bg-red-600"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Tolak
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Summary & Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-white shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              Rekap per Pertemuan (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">vw_rekap_presensi_per_mk</code>)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">MK / Pertemuan</th>
                  <th className="px-3 py-2.5 font-semibold">Tanggal</th>
                  <th className="px-3 py-2.5 font-semibold text-center">Menunggu</th>
                  <th className="px-3 py-2.5 font-semibold text-center">Setuju</th>
                  <th className="px-3 py-2.5 font-semibold text-center">Tolak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {rekap.map((r) => (
                  <tr key={r.id_pertemuan}>
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-800">
                      {r.kode_mk} P-{r.pertemuan_ke}
                    </td>
                    <td className="px-3 py-2.5">{formatDate(r.tanggal_pertemuan)}</td>
                    <td className="px-3 py-2.5 text-center text-amber-700 font-bold">{r.jumlah_menunggu}</td>
                    <td className="px-3 py-2.5 text-center text-emerald-700 font-bold">{r.jumlah_disetujui}</td>
                    <td className="px-3 py-2.5 text-center text-red-700 font-bold">{r.jumlah_ditolak}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl bg-white shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <History className="h-4 w-4 text-blue-600" />
              Audit Trail Validasi (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">log_validasi_presensi</code>)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Aju #</th>
                  <th className="px-3 py-2.5 font-semibold">Perubahan</th>
                  <th className="px-3 py-2.5 font-semibold">Validator</th>
                  <th className="px-3 py-2.5 font-semibold">Catatan Validasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id_log}>
                    <td className="px-3 py-2.5 font-mono">{l.id_pengajuan}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="text-slate-500">{l.status_lama}</span> →{' '}
                      <span className="font-bold text-slate-900">{l.status_baru}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-800">{l.nama_validator}</div>
                      <div className="text-[10px] text-slate-400">{formatDateTime(l.waktu_aksi)}</div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{l.catatan_validasi || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
