import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calculator,
  CheckCircle2,
  Database,
  GraduationCap,
  Plus,
  Save,
  Users,
} from 'lucide-react';
import client from '../api/client';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';
import SqlBadge from '../components/SqlBadge';

const TABS = [
  { id: 'transkrip', label: 'Transkrip IPS', icon: GraduationCap },
  { id: 'peserta', label: 'Peserta Kelas & Nilai', icon: Users },
  { id: 'skala', label: 'Skala IP & Simulator', icon: Calculator },
  { id: 'master', label: 'Master Data', icon: Database },
];

const COURSE_COLORS = ['#0d9488', '#1d4ed8', '#b91c1c', '#6d28d9'];

function prestasiBadge(status) {
  switch (status) {
    case 'Sangat Memuaskan':
      return 'bg-emerald-100 text-emerald-800';
    case 'Memuaskan':
      return 'bg-blue-100 text-blue-800';
    case 'Cukup':
      return 'bg-amber-100 text-amber-800';
    case 'Peringatan Akademik':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-slate-100 text-slate-600';
  }
}

export default function AkademikNilaiPage() {
  const { refreshToken, refreshGlobalData } = useUser();
  const { showSuccess, showPgError } = useToast();

  const [tab, setTab] = useState('transkrip');
  const [transkrip, setTranskrip] = useState([]);
  const [peserta, setPeserta] = useState([]);
  const [skalaIp, setSkalaIp] = useState([]);
  const [mahasiswa, setMahasiswa] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [mataKuliah, setMataKuliah] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [ipsForm, setIpsForm] = useState({ nim: '251524074', kode_semester: '20261' });
  const [ipsResult, setIpsResult] = useState(null);

  const [gradeDrafts, setGradeDrafts] = useState({});

  const [enrollForm, setEnrollForm] = useState({
    nim: '251524088',
    kode_mk: '25TI2105',
    kode_semester: '20261',
    peran_kelas: 'Reguler',
    nilai_angka: '',
  });

  const [simNilai, setSimNilai] = useState('77.5');
  const [simResult, setSimResult] = useState(null);
  const [simError, setSimError] = useState('');

  const [mhsForm, setMhsForm] = useState({
    nim: '',
    nama_lengkap: '',
    email: '',
    angkatan: '2025',
    kelas: '2C',
  });
  const [semForm, setSemForm] = useState({
    kode_semester: '',
    tahun_ajaran: '2026/2027',
    semester_ke: '4',
    tanggal_mulai: '',
    tanggal_selesai: '',
    is_active: false,
  });
  const [mkForm, setMkForm] = useState({
    kode_mk: '',
    nama_mk: '',
    sks: '3',
    jenis_mk: 'Praktek',
  });

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [trRes, pkRes, skRes, mhsRes, semRes, mkRes] = await Promise.all([
        client.get('/akademik/transkrip'),
        client.get('/akademik/peserta-kelas'),
        client.get('/akademik/skala-ip'),
        client.get('/akademik/mahasiswa'),
        client.get('/akademik/semester'),
        client.get('/akademik/mata-kuliah'),
      ]);

      setTranskrip(Array.isArray(trRes.data?.data) ? trRes.data.data : []);
      const pkRows = Array.isArray(pkRes.data?.data) ? pkRes.data.data : [];
      setPeserta(pkRows);
      const drafts = {};
      pkRows.forEach((r) => {
        drafts[r.id_peserta] = r.nilai_angka === null || r.nilai_angka === undefined ? '' : String(r.nilai_angka);
      });
      setGradeDrafts(drafts);

      setSkalaIp(Array.isArray(skRes.data?.data) ? skRes.data.data : []);
      setMahasiswa(Array.isArray(mhsRes.data?.data) ? mhsRes.data.data : []);
      setSemesters(Array.isArray(semRes.data?.data) ? semRes.data.data : []);
      setMataKuliah(Array.isArray(mkRes.data?.data) ? mkRes.data.data : []);
    } catch (err) {
      showPgError(err, 'Gagal Memuat Data Akademik');
    } finally {
      setLoading(false);
    }
  }, [showPgError]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, refreshToken]);

  const handleCheckIps = async (e) => {
    e.preventDefault();
    try {
      const res = await client.get(
        `/akademik/ips?nim=${encodeURIComponent(ipsForm.nim)}&kode_semester=${encodeURIComponent(ipsForm.kode_semester)}`
      );
      setIpsResult(res.data?.data || null);
      showSuccess(`fn_hitung_ips('${ipsForm.nim}', '${ipsForm.kode_semester}') = ${res.data?.data?.ips}`);
    } catch (err) {
      showPgError(err);
    }
  };

  const handleUpdateGrade = async (idPeserta, nilaiValue) => {
    if (busy) return;
    setBusy(true);
    try {
      const payload = {
        nilai_angka: nilaiValue === '' || nilaiValue === null ? null : nilaiValue,
      };
      const res = await client.patch(`/akademik/peserta-kelas/${idPeserta}/nilai`, payload);
      const updated = res.data?.data;
      showSuccess(
        `Nilai diperbarui: ${updated.nilai_angka ?? 'NULL'} → Huruf Mutu: ${updated.huruf_mutu ?? 'NULL'} (Bobot: ${updated.bobot_mutu ?? '-'})`
      );
      fetchAll();
    } catch (err) {
      showPgError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleEnroll = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await client.post('/akademik/peserta-kelas', {
        ...enrollForm,
        nilai_angka: enrollForm.nilai_angka === '' ? null : enrollForm.nilai_angka,
      });
      showSuccess('Mahasiswa berhasil didaftarkan ke kelas.');
      setEnrollForm((p) => ({ ...p, nilai_angka: '' }));
      fetchAll();
      refreshGlobalData();
    } catch (err) {
      showPgError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleSimKonversi = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setSimError('');
    setSimResult(null);
    try {
      const res = await client.get(`/akademik/konversi-mutu?nilai=${encodeURIComponent(simNilai)}`);
      setSimResult(res.data?.data || null);
      showSuccess(`fn_konversi_mutu(${simNilai}) = ${res.data?.data?.huruf_mutu} (${res.data?.data?.bobot_mutu})`);
    } catch (err) {
      setSimError(err?.response?.data?.message || err.message);
      showPgError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleAddMahasiswa = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await client.post('/akademik/mahasiswa', {
        ...mhsForm,
        angkatan: Number(mhsForm.angkatan),
      });
      showSuccess(`Mahasiswa ${mhsForm.nama_lengkap} berhasil ditambahkan.`);
      setMhsForm({ nim: '', nama_lengkap: '', email: '', angkatan: '2025', kelas: '2C' });
      fetchAll();
      refreshGlobalData();
    } catch (err) {
      showPgError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleAddSemester = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await client.post('/akademik/semester', {
        ...semForm,
        semester_ke: Number(semForm.semester_ke),
      });
      showSuccess(`Semester ${semForm.kode_semester} berhasil ditambahkan.`);
      setSemForm({
        kode_semester: '',
        tahun_ajaran: '2026/2027',
        semester_ke: '4',
        tanggal_mulai: '',
        tanggal_selesai: '',
        is_active: false,
      });
      fetchAll();
    } catch (err) {
      showPgError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSemester = async (kodeSemester, targetActive, exclusive) => {
    if (busy) return;
    setBusy(true);
    try {
      const url = `/akademik/semester/${encodeURIComponent(kodeSemester)}/status${exclusive ? '?exclusive=true' : ''}`;
      await client.patch(url, { is_active: targetActive });
      showSuccess(
        exclusive
          ? `Semester ${kodeSemester} diaktifkan secara eksklusif.`
          : `Status semester ${kodeSemester} diubah menjadi ${targetActive ? 'Aktif' : 'Nonaktif'}.`
      );
      fetchAll();
      refreshGlobalData();
    } catch (err) {
      showPgError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleAddMk = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await client.post('/akademik/mata-kuliah', {
        ...mkForm,
        sks: Number(mkForm.sks),
      });
      showSuccess(`Mata kuliah ${mkForm.kode_mk} berhasil ditambahkan.`);
      setMkForm({ kode_mk: '', nama_mk: '', sks: '3', jenis_mk: 'Praktek' });
      fetchAll();
    } catch (err) {
      showPgError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* P020-Overdose Dark Slate Admin Banner (07_user_management.png) */}
      <div
        className="rounded-2xl text-white shadow-sm p-5 sm:p-6 flex items-center justify-between gap-4"
        style={{ background: 'linear-gradient(135deg, #1e293b, #334155)' }}
      >
        <div className="flex items-start gap-4">
          <div className="h-12 w-12 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-semibold text-slate-200 mb-1.5">
              Administrasi Akademik • 3NF PostgreSQL
            </span>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Akademik, Nilai & Transkrip IPS</h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              Konversi nilai otomatis, kalkulasi IPS via JOIN skala_ip, serta pengelolaan master data mahasiswa, semester, dan mata kuliah.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <SqlBadge label="vw_transkrip_ips_semester" />
        <SqlBadge label="trg_konversi_nilai_peserta" />
        <SqlBadge label="fn_konversi_mutu()" />
        <SqlBadge label="uq_semester_aktif_tunggal" />
      </div>

      {/* P020-Overdose Floating Segmented Pill Tab Bar (06_global_chat.png) */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-white p-1.5 shadow-sm border border-slate-100">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-blue-700 hover:bg-blue-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading && (
        <div className="rounded-2xl bg-white shadow-sm border border-slate-100 p-10 text-center text-sm text-slate-500">
          Memuat data akademik...
        </div>
      )}

      {/* TAB 1: TRANSKRIP IPS */}
      {!loading && tab === 'transkrip' && (
        <div className="space-y-5">
          <section className="rounded-2xl bg-white shadow-sm border border-slate-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Transkrip IPS per Semester</h3>
              <p className="text-xs text-slate-500">
                Dihitung dinamis (3NF) dengan <code className="font-mono">JOIN skala_ip</code> melalui <code className="font-mono">fn_hitung_ips()</code>.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 font-semibold">NIM</th>
                    <th className="px-4 py-3 font-semibold">Nama Lengkap</th>
                    <th className="px-4 py-3 font-semibold">Semester</th>
                    <th className="px-4 py-3 font-semibold text-center">Total SKS</th>
                    <th className="px-4 py-3 font-semibold text-center">IPS</th>
                    <th className="px-4 py-3 font-semibold">Status Prestasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transkrip.map((row) => (
                    <tr key={`${row.nim}-${row.kode_semester}`} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-700">{row.nim}</td>
                      <td className="px-4 py-3.5 font-bold text-slate-900">{row.nama_lengkap}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        <span className="font-mono font-semibold">{row.kode_semester}</span> • Sem {row.semester_ke} ({row.tahun_ajaran})
                      </td>
                      <td className="px-4 py-3.5 text-center font-semibold tabular-nums">{row.total_sks}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="font-mono text-base font-extrabold text-blue-700 tabular-nums">{row.ips}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex rounded-full px-3 py-0.5 text-xs font-bold ${prestasiBadge(row.status_prestasi)}`}>
                          {row.status_prestasi || '-'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl bg-white shadow-sm border border-slate-100 p-5">
            <h4 className="text-sm font-bold text-slate-900">
              Uji Cepat <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">fn_hitung_ips(nim, kode_semester)</code>
            </h4>
            <form onSubmit={handleCheckIps} className="mt-3 flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Mahasiswa</label>
                <select
                  value={ipsForm.nim}
                  onChange={(e) => setIpsForm((p) => ({ ...p, nim: e.target.value }))}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {mahasiswa.map((m) => (
                    <option key={m.nim} value={m.nim}>
                      {m.nim} — {m.nama_lengkap}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Semester</label>
                <select
                  value={ipsForm.kode_semester}
                  onChange={(e) => setIpsForm((p) => ({ ...p, kode_semester: e.target.value }))}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {semesters.map((s) => (
                    <option key={s.kode_semester} value={s.kode_semester}>
                      {s.kode_semester} (Sem {s.semester_ke})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="rounded-full bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Hitung IPS
              </button>
              {ipsResult && (
                <div className="rounded-full border border-blue-200 bg-blue-50 px-4 py-1.5 text-sm">
                  Hasil IPS: <span className="font-mono font-bold text-blue-800">{ipsResult.ips}</span>
                </div>
              )}
            </form>
          </section>
        </div>
      )}

      {/* TAB 2: PESERTA KELAS & INPUT NILAI */}
      {!loading && tab === 'peserta' && (
        <div className="space-y-5">
          <section className="rounded-2xl bg-white shadow-sm border border-slate-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Peserta Kelas & Input Nilai Angka</h3>
              <p className="text-xs text-slate-500">
                Ubah <code className="font-mono">nilai_angka</code> lalu klik Simpan — trigger <code className="font-mono">trg_konversi_nilai_peserta</code> otomatis memperbarui <code className="font-mono">huruf_mutu</code> dan IPS.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Mahasiswa</th>
                    <th className="px-4 py-3 font-semibold">Mata Kuliah</th>
                    <th className="px-4 py-3 font-semibold text-center">Peran</th>
                    <th className="px-4 py-3 font-semibold">Nilai Angka (0-100)</th>
                    <th className="px-4 py-3 font-semibold text-center">Huruf</th>
                    <th className="px-4 py-3 font-semibold text-center">Bobot</th>
                    <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {peserta.map((p) => (
                    <tr key={p.id_peserta} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-bold text-slate-900">{p.nama_lengkap}</p>
                        <p className="font-mono text-xs text-slate-500">{p.nim}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs font-semibold text-blue-700">{p.kode_mk}</span>
                        <span className="text-xs text-slate-600"> — {p.nama_mk} ({p.sks} SKS)</span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            p.peran_kelas === 'PJ'
                              ? 'bg-amber-400 text-slate-900'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {p.peran_kelas}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          step="0.01"
                          value={gradeDrafts[p.id_peserta] ?? ''}
                          onChange={(e) =>
                            setGradeDrafts((prev) => ({ ...prev, [p.id_peserta]: e.target.value }))
                          }
                          placeholder="NULL"
                          className="w-28 rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-500 focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex min-w-[36px] justify-center rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-900">
                          {p.huruf_mutu ?? '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs text-slate-700 tabular-nums">
                        {p.bobot_mutu ?? '-'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateGrade(p.id_peserta, gradeDrafts[p.id_peserta])}
                          className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          <Save className="h-3.5 w-3.5" />
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateGrade(p.id_peserta, null)}
                          className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          Set NULL
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl bg-white shadow-sm border border-slate-100 p-5">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-blue-600" />
              Daftarkan Peserta Kelas Baru
            </h4>
            <form onSubmit={handleEnroll} className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Mahasiswa</label>
                <select
                  value={enrollForm.nim}
                  onChange={(e) => setEnrollForm((p) => ({ ...p, nim: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {mahasiswa.map((m) => (
                    <option key={m.nim} value={m.nim}>
                      {m.nim} — {m.nama_lengkap}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Mata Kuliah</label>
                <select
                  value={enrollForm.kode_mk}
                  onChange={(e) => setEnrollForm((p) => ({ ...p, kode_mk: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {mataKuliah.map((mk) => (
                    <option key={mk.kode_mk} value={mk.kode_mk}>
                      {mk.kode_mk} — {mk.nama_mk}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Semester</label>
                <select
                  value={enrollForm.kode_semester}
                  onChange={(e) => setEnrollForm((p) => ({ ...p, kode_semester: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {semesters.map((s) => (
                    <option key={s.kode_semester} value={s.kode_semester}>
                      {s.kode_semester}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Peran</label>
                <select
                  value={enrollForm.peran_kelas}
                  onChange={(e) => setEnrollForm((p) => ({ ...p, peran_kelas: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                >
                  <option value="Reguler">Reguler</option>
                  <option value="PJ">PJ</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nilai Awal (Opsional)</label>
                <input
                  type="number"
                  step="0.01"
                  value={enrollForm.nilai_angka}
                  onChange={(e) => setEnrollForm((p) => ({ ...p, nilai_angka: e.target.value }))}
                  placeholder="0 - 100"
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Daftarkan
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 3: SKALA IP & SIMULATOR */}
      {!loading && tab === 'skala' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl bg-white shadow-sm border border-slate-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Tabel Referensi <code className="font-mono text-sm bg-slate-100 px-1.5 py-0.5 rounded">skala_ip</code>
              </h3>
              <p className="text-xs text-slate-500">Acuan tunggal konversi nilai angka → huruf mutu → bobot mutu.</p>
            </div>
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3 font-semibold">Huruf Mutu</th>
                  <th className="px-4 py-3 font-semibold text-center">Rentang Nilai</th>
                  <th className="px-4 py-3 font-semibold text-center">Bobot Mutu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {skalaIp.map((s) => (
                  <tr key={s.huruf_mutu}>
                    <td className="px-4 py-3 font-mono font-bold text-blue-700">{s.huruf_mutu}</td>
                    <td className="px-4 py-3 text-center font-mono text-xs text-slate-700">
                      {s.nilai_min} – {s.nilai_max}
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-bold text-slate-900">
                      {s.bobot_mutu}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="rounded-2xl bg-white shadow-sm border border-slate-100 p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Uji <code className="font-mono text-sm bg-slate-100 px-1.5 py-0.5 rounded">fn_konversi_mutu(nilai)</code>
              </h3>
              <p className="text-xs text-slate-500">
                Coba <code className="font-mono">77.5</code> → <code className="font-mono">AB (3.50)</code>, atau <code className="font-mono">105</code> untuk memicu error PostgreSQL.
              </p>
            </div>
            <form onSubmit={handleSimKonversi} className="flex items-end gap-3">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nilai Angka</label>
                <input
                  type="number"
                  step="any"
                  value={simNilai}
                  onChange={(e) => setSimNilai(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Konversi
              </button>
            </form>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSimNilai('77.5')}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-mono font-semibold hover:bg-slate-100"
              >
                Set 77.5
              </button>
              <button
                type="button"
                onClick={() => setSimNilai('105')}
                className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-mono font-semibold text-red-700 hover:bg-red-100"
              >
                Set 105 (Negatif)
              </button>
            </div>

            {simResult && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 flex items-center gap-3">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-emerald-700">Hasil PostgreSQL:</p>
                  <p className="text-lg font-bold font-mono text-emerald-950">
                    {simResult.huruf_mutu} ({simResult.bobot_mutu})
                  </p>
                </div>
              </div>
            )}

            {simError && (
              <div className="rounded-2xl border border-red-300 bg-red-50 p-4 flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-red-800">PostgreSQL Error</p>
                  <p className="text-sm text-red-900">{simError}</p>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: MASTER DATA */}
      {!loading && tab === 'master' && (
        <div className="space-y-6">
          {/* Mahasiswa */}
          <section className="rounded-2xl bg-white shadow-sm border border-slate-100 p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Mahasiswa (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">uq_mahasiswa_email</code>)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">NIM</th>
                    <th className="px-3 py-2.5 font-semibold">Nama</th>
                    <th className="px-3 py-2.5 font-semibold">Email</th>
                    <th className="px-3 py-2.5 font-semibold text-center">Angkatan</th>
                    <th className="px-3 py-2.5 font-semibold text-center">Kelas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mahasiswa.map((m) => (
                    <tr key={m.nim}>
                      <td className="px-3 py-2.5 font-mono text-xs">{m.nim}</td>
                      <td className="px-3 py-2.5 font-bold text-slate-900">{m.nama_lengkap}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">{m.email}</td>
                      <td className="px-3 py-2.5 text-center text-xs">{m.angkatan}</td>
                      <td className="px-3 py-2.5 text-center text-xs">{m.kelas}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <form onSubmit={handleAddMahasiswa} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 pt-3 border-t border-slate-100">
              <input
                type="text"
                placeholder="NIM (10 digit)"
                value={mhsForm.nim}
                onChange={(e) => setMhsForm((p) => ({ ...p, nim: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                required
              />
              <input
                type="text"
                placeholder="Nama Lengkap"
                value={mhsForm.nama_lengkap}
                onChange={(e) => setMhsForm((p) => ({ ...p, nama_lengkap: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                required
              />
              <input
                type="email"
                placeholder="Email (uji duplikat)"
                value={mhsForm.email}
                onChange={(e) => setMhsForm((p) => ({ ...p, email: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs sm:col-span-2"
                required
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  placeholder="Angkatan"
                  value={mhsForm.angkatan}
                  onChange={(e) => setMhsForm((p) => ({ ...p, angkatan: e.target.value }))}
                  className="w-20 rounded-xl border border-slate-300 px-2 py-1.5 text-xs"
                  required
                />
                <input
                  type="text"
                  placeholder="Kelas"
                  value={mhsForm.kelas}
                  onChange={(e) => setMhsForm((p) => ({ ...p, kelas: e.target.value }))}
                  className="w-16 rounded-xl border border-slate-300 px-2 py-1.5 text-xs"
                  required
                />
              </div>
              <button
                type="submit"
                className="rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Tambah Mahasiswa
              </button>
            </form>
          </section>

          {/* Semester */}
          <section className="rounded-2xl bg-white shadow-sm border border-slate-100 p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Semester (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">uq_semester_aktif_tunggal</code>)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Kode</th>
                    <th className="px-3 py-2.5 font-semibold">Tahun Ajaran</th>
                    <th className="px-3 py-2.5 font-semibold text-center">Semester Ke</th>
                    <th className="px-3 py-2.5 font-semibold text-center">Status</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {semesters.map((s) => (
                    <tr key={s.kode_semester}>
                      <td className="px-3 py-2.5 font-mono text-xs font-semibold">{s.kode_semester}</td>
                      <td className="px-3 py-2.5 text-xs">{s.tahun_ajaran}</td>
                      <td className="px-3 py-2.5 text-center text-xs">{s.semester_ke}</td>
                      <td className="px-3 py-2.5 text-center">
                        {s.is_active ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                            Aktif
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                            Nonaktif
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1.5">
                        {!s.is_active && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleSemester(s.kode_semester, true, true)}
                              className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-600 hover:text-white"
                            >
                              Aktifkan (Normal)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleSemester(s.kode_semester, true, false)}
                              className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-600 hover:text-white"
                            >
                              Paksa Aktifkan (Uji Partial Index)
                            </button>
                          </>
                        )}
                        {s.is_active && (
                          <button
                            type="button"
                            onClick={() => handleToggleSemester(s.kode_semester, false, false)}
                            className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Nonaktifkan
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <form onSubmit={handleAddSemester} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 pt-3 border-t border-slate-100">
              <input
                type="text"
                placeholder="Kode (20262)"
                value={semForm.kode_semester}
                onChange={(e) => setSemForm((p) => ({ ...p, kode_semester: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                required
              />
              <input
                type="text"
                placeholder="Tahun Ajaran"
                value={semForm.tahun_ajaran}
                onChange={(e) => setSemForm((p) => ({ ...p, tahun_ajaran: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                required
              />
              <input
                type="number"
                min="1"
                max="8"
                placeholder="Sem ke (1-8)"
                value={semForm.semester_ke}
                onChange={(e) => setSemForm((p) => ({ ...p, semester_ke: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                required
              />
              <input
                type="date"
                value={semForm.tanggal_mulai}
                onChange={(e) => setSemForm((p) => ({ ...p, tanggal_mulai: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                required
              />
              <input
                type="date"
                value={semForm.tanggal_selesai}
                onChange={(e) => setSemForm((p) => ({ ...p, tanggal_selesai: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                required
              />
              <button
                type="submit"
                className="rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Tambah Semester
              </button>
            </form>
          </section>

          {/* Mata Kuliah Gradient Cards (03_courses.png) + Add Form */}
          <section className="rounded-2xl bg-white shadow-sm border border-slate-100 p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-blue-600" />
              Daftar Mata Kuliah
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {mataKuliah.map((mk, idx) => (
                <div
                  key={mk.kode_mk}
                  className="card-gradient rounded-2xl p-5 text-white shadow-sm"
                  style={{ backgroundColor: COURSE_COLORS[idx % COURSE_COLORS.length] }}
                >
                  <div className="relative z-10 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                        {mk.kode_mk}
                      </span>
                      <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
                        {mk.sks} SKS
                      </span>
                    </div>
                    <h4 className="text-lg font-bold leading-snug">{mk.nama_mk}</h4>
                    <span className="inline-block rounded-md bg-white/25 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide">
                      {mk.jenis_mk}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddMk} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 pt-3 border-t border-slate-100">
              <input
                type="text"
                placeholder="Kode MK"
                value={mkForm.kode_mk}
                onChange={(e) => setMkForm((p) => ({ ...p, kode_mk: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                required
              />
              <input
                type="text"
                placeholder="Nama Mata Kuliah"
                value={mkForm.nama_mk}
                onChange={(e) => setMkForm((p) => ({ ...p, nama_mk: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs sm:col-span-2"
                required
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min="1"
                  placeholder="SKS"
                  value={mkForm.sks}
                  onChange={(e) => setMkForm((p) => ({ ...p, sks: e.target.value }))}
                  className="w-20 rounded-xl border border-slate-300 px-2 py-1.5 text-xs"
                  required
                />
                <select
                  value={mkForm.jenis_mk}
                  onChange={(e) => setMkForm((p) => ({ ...p, jenis_mk: e.target.value }))}
                  className="flex-1 rounded-xl border border-slate-300 px-2 py-1.5 text-xs"
                >
                  <option value="Praktek">Praktek</option>
                  <option value="Teori">Teori</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Tambah MK
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
