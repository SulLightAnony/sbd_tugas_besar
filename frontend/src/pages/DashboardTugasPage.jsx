import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  Hourglass,
  Layers,
  Lock,
  Plus,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import client from '../api/client';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';
import SqlBadge from '../components/SqlBadge';

function formatDateTime(val) {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSisaWaktu(text, detik) {
  if (typeof text !== 'string' || !text) return '-';
  const n = Number(detik);
  if (!Number.isNaN(n)) {
    const abs = Math.abs(n);
    const days = Math.floor(abs / 86400);
    const hours = Math.floor((abs % 86400) / 3600);
    const mins = Math.floor((abs % 3600) / 60);
    const parts = [];
    if (days > 0) parts.push(`${days} hari`);
    if (hours > 0) parts.push(`${hours} jam`);
    if (days === 0 && mins > 0) parts.push(`${mins} menit`);
    const label = parts.length > 0 ? parts.join(' ') : '< 1 menit';
    return n < 0 ? `Lewat ${label}` : `${label} lagi`;
  }
  return text;
}

function toDatetimeLocalValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function DashboardTugasPage() {
  const { activeNim, activeUser, isAdmin, refreshToken, refreshGlobalData } = useUser();
  const { showSuccess, showPgError } = useToast();

  const [dashboardRows, setDashboardRows] = useState([]);
  const [taskCatalog, setTaskCatalog] = useState([]);
  const [courses, setCourses] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showDeleted, setShowDeleted] = useState(false);
  const [generatingReminder, setGeneratingReminder] = useState(false);

  // Edit submission modal
  const [editRow, setEditRow] = useState(null);
  const [editStatus, setEditStatus] = useState('Sedang Dikerjakan');
  const [editWaktuSelesai, setEditWaktuSelesai] = useState('');
  const [savingSubmission, setSavingSubmission] = useState(false);

  // Create task modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTask, setNewTask] = useState({
    kode_mk: '25TI2104',
    kode_semester: '20261',
    judul_tugas: '',
    deskripsi_tugas: '',
    tenggat_waktu: '',
    batas_toleransi_hari: '7',
  });
  const [creatingTask, setCreatingTask] = useState(false);

  const fetchData = useCallback(async () => {
    if (!activeNim) return;
    setLoading(true);
    try {
      const dashUrl = isAdmin
        ? '/tugas/dashboard'
        : `/tugas/dashboard?nim=${encodeURIComponent(activeNim)}`;
      const [dashRes, listRes, mkRes, semRes] = await Promise.all([
        client.get(dashUrl),
        client.get(`/tugas/list?include_deleted=${showDeleted ? 'true' : 'false'}`),
        client.get('/akademik/mata-kuliah'),
        client.get('/akademik/semester'),
      ]);
      setDashboardRows(Array.isArray(dashRes.data?.data) ? dashRes.data.data : []);
      setTaskCatalog(Array.isArray(listRes.data?.data) ? listRes.data.data : []);
      setCourses(Array.isArray(mkRes.data?.data) ? mkRes.data.data : []);
      const semList = Array.isArray(semRes.data?.data) ? semRes.data.data : [];
      setSemesters(semList);
      const activeSem = semList.find((s) => s.is_active);
      if (activeSem) {
        setNewTask((prev) => ({
          ...prev,
          kode_semester: prev.kode_semester || activeSem.kode_semester,
        }));
      }
    } catch (err) {
      showPgError(err, 'Gagal Memuat Data Tugas');
    } finally {
      setLoading(false);
    }
  }, [activeNim, isAdmin, showDeleted, showPgError]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshToken]);

  const activeSemester = useMemo(() => semesters.find((s) => s.is_active), [semesters]);

  const courseMap = useMemo(() => {
    const map = {};
    courses.forEach((c) => {
      map[c.kode_mk] = c;
    });
    return map;
  }, [courses]);

  const kpi = useMemo(() => {
    const total = dashboardRows.length;
    const selesai = dashboardRows.filter((r) => r.status_pengerjaan === 'Selesai').length;
    const pending = dashboardRows.filter((r) => r.status_pengerjaan !== 'Selesai').length;
    const terkunci = dashboardRows.filter((r) => r.is_locked).length;
    return { total, selesai, pending, terkunci };
  }, [dashboardRows]);

  const filteredRows = useMemo(() => {
    if (statusFilter === 'done') return dashboardRows.filter((r) => r.status_pengerjaan === 'Selesai');
    if (statusFilter === 'pending') return dashboardRows.filter((r) => r.status_pengerjaan !== 'Selesai');
    if (statusFilter === 'locked') return dashboardRows.filter((r) => r.is_locked);
    return dashboardRows;
  }, [dashboardRows, statusFilter]);

  const handleOpenEdit = (row) => {
    setEditRow(row);
    setEditStatus(row.status_pengerjaan || 'Belum Dikerjakan');
    setEditWaktuSelesai(toDatetimeLocalValue(row.waktu_selesai));
  };

  const handleSaveSubmission = async (e) => {
    e.preventDefault();
    if (!editRow || savingSubmission) return;
    setSavingSubmission(true);
    try {
      const payload = {
        nim: editRow.nim,
        status_pengerjaan: editStatus,
        waktu_selesai: editWaktuSelesai ? editWaktuSelesai.replace('T', ' ') + ':00' : null,
      };
      await client.post(`/tugas/${editRow.id_tugas}/pengumpulan`, payload);
      showSuccess(`Status tugas "${editRow.judul_tugas}" diperbarui menjadi ${editStatus}.`);
      setEditRow(null);
      fetchData();
    } catch (err) {
      showPgError(err);
    } finally {
      setSavingSubmission(false);
    }
  };

  const handleGenerateReminder = async () => {
    if (generatingReminder) return;
    setGeneratingReminder(true);
    try {
      const res = await client.post('/tugas/generate-reminder');
      showSuccess(
        `sp_generate_reminder_tugas() selesai. Total notifikasi saat ini: ${res.data?.total_notifikasi ?? 0} (deduplikasi aktif).`
      );
      refreshGlobalData();
    } catch (err) {
      showPgError(err);
    } finally {
      setGeneratingReminder(false);
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (creatingTask) return;
    setCreatingTask(true);
    try {
      await client.post('/tugas', {
        kode_mk: newTask.kode_mk,
        kode_semester: newTask.kode_semester,
        judul_tugas: newTask.judul_tugas,
        deskripsi_tugas: newTask.deskripsi_tugas,
        tenggat_waktu: newTask.tenggat_waktu ? newTask.tenggat_waktu.replace('T', ' ') + ':00' : null,
        batas_toleransi_hari: newTask.batas_toleransi_hari === '' ? 7 : Number(newTask.batas_toleransi_hari),
      });
      showSuccess(`Tugas "${newTask.judul_tugas}" berhasil ditambahkan.`);
      setCreateOpen(false);
      setNewTask({
        kode_mk: courses[0]?.kode_mk || '25TI2104',
        kode_semester: activeSemester?.kode_semester || '20261',
        judul_tugas: '',
        deskripsi_tugas: '',
        tenggat_waktu: '',
        batas_toleransi_hari: '7',
      });
      fetchData();
    } catch (err) {
      showPgError(err);
    } finally {
      setCreatingTask(false);
    }
  };

  const handleSoftDelete = async (task) => {
    try {
      await client.patch(`/tugas/${task.id_tugas}/soft-delete`);
      showSuccess(`Tugas "${task.judul_tugas}" di-soft delete (is_deleted = TRUE).`);
      fetchData();
    } catch (err) {
      showPgError(err);
    }
  };

  return (
    <div className="space-y-5">
      {/* Greeting Header matching P020-Overdose dashboard.php */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Selamat Datang, {activeUser?.nama_lengkap || 'Pengguna'}!
          </h2>
          <div className="mt-2 flex items-center gap-1.5 flex-wrap">
            <SqlBadge label="vw_dashboard_tugas_mahasiswa" />
            <SqlBadge label="trg_status_pengumpulan_tugas" />
            <SqlBadge label="sp_generate_reminder_tugas()" />
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleGenerateReminder}
            disabled={generatingReminder}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-900 hover:text-white disabled:opacity-60 transition-colors"
          >
            <BellRing className="h-3.5 w-3.5" />
            {generatingReminder ? 'Memproses...' : 'Generate Reminder H-1'}
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 shadow-sm transition-colors"
          >
            <Plus className="h-4 w-4" />
            Tambah Tugas
          </button>
        </div>
      </div>

      {/* P020-Overdose Blue Active Semester Banner (tasks.php) */}
      <div
        className="rounded-2xl text-white shadow-sm overflow-hidden p-5 sm:p-6 flex items-center justify-between gap-4"
        style={{ background: 'linear-gradient(135deg, #1e3a8a, #3b82f6)' }}
      >
        <div>
          <span className="inline-block rounded-full bg-white/20 px-3 py-0.5 text-xs font-semibold text-white mb-2">
            Semester Aktif
          </span>
          <h3 className="text-lg sm:text-xl font-bold leading-snug">
            {activeSemester
              ? `Semester ${activeSemester.semester_ke} — Tahun Ajaran ${activeSemester.tahun_ajaran} (${activeSemester.kode_semester})`
              : 'Semester Aktif (20261)'}
          </h3>
          <p className="text-xs sm:text-sm text-white/80 mt-0.5">
            D4 Teknik Informatika • Kelas 2C • Angkatan 2025
          </p>
        </div>
        <ClipboardList className="hidden md:block h-14 w-14 text-white/25 shrink-0" aria-hidden="true" />
      </div>

      {/* P020-Overdose 3 Solid Vibrant Stat Cards */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'done' ? 'all' : 'done'))}
          className={`stat-card bg-[#10b981] text-left cursor-pointer ${
            statusFilter === 'done' ? 'ring-2 ring-offset-2 ring-[#10b981]' : ''
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3.5">
            <CheckCircle2 className="h-7 w-7 sm:h-8 sm:w-8 text-white shrink-0" />
            <div>
              <div className="text-xl sm:text-2xl font-bold leading-none tabular-nums">{kpi.selesai}</div>
              <div className="text-xs sm:text-sm font-medium text-white/90 mt-1">Selesai</div>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'pending' ? 'all' : 'pending'))}
          className={`stat-card bg-[#f59e0b] text-left cursor-pointer ${
            statusFilter === 'pending' ? 'ring-2 ring-offset-2 ring-[#f59e0b]' : ''
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3.5">
            <Hourglass className="h-7 w-7 sm:h-8 sm:w-8 text-white shrink-0" />
            <div>
              <div className="text-xl sm:text-2xl font-bold leading-none tabular-nums">{kpi.pending}</div>
              <div className="text-xs sm:text-sm font-medium text-white/90 mt-1">Pending</div>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'locked' ? 'all' : 'locked'))}
          className={`stat-card bg-[#ef4444] text-left cursor-pointer ${
            statusFilter === 'locked' ? 'ring-2 ring-offset-2 ring-[#ef4444]' : ''
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3.5">
            <AlertTriangle className="h-7 w-7 sm:h-8 sm:w-8 text-white shrink-0" />
            <div>
              <div className="text-xl sm:text-2xl font-bold leading-none tabular-nums">{kpi.terkunci}</div>
              <div className="text-xs sm:text-sm font-medium text-white/90 mt-1">Terkunci</div>
            </div>
          </div>
        </button>
      </div>

      {/* Filter Pill Bar (tasks.php) */}
      <div className="rounded-2xl bg-white shadow-sm border border-slate-100 p-2.5 flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: `Semua Tugas (${kpi.total})`, icon: Layers },
          { id: 'pending', label: `Pending (${kpi.pending})`, icon: Hourglass },
          { id: 'done', label: `Selesai (${kpi.selesai})`, icon: CheckCircle2 },
          { id: 'locked', label: `Terkunci (${kpi.terkunci})`, icon: Lock },
        ].map((f) => {
          const Icon = f.icon;
          const active = statusFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Task List Card (dashboard.php style) */}
      <section className="rounded-2xl bg-white shadow-sm border border-slate-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-900">Daftar Tugas & Progres Pengumpulan</h3>
            <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-slate-900 px-1.5 text-xs font-bold text-white tabular-nums">
              {filteredRows.length}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Baris terkunci tetap dapat diklik untuk mendemonstrasikan penolakan trigger PostgreSQL.
          </p>
        </div>

        <div className="p-4 space-y-3">
          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">Memuat data tugas...</div>
          ) : filteredRows.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Tidak ada tugas yang cocok dengan filter ini.
            </div>
          ) : (
            filteredRows.map((row) => {
              const late = Number(row.sisa_detik) < 0;
              const jenisMk = courseMap[row.kode_mk]?.jenis_mk || 'Praktek';
              return (
                <div
                  key={`${row.id_tugas}-${row.nim}`}
                  className={`rounded-2xl border p-4 transition-all hover:shadow-md ${
                    row.is_locked
                      ? 'border-red-200 bg-red-50/40'
                      : 'border-slate-200/80 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-slate-800">{row.nama_mk}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            jenisMk === 'Praktek'
                              ? 'bg-amber-400 text-slate-900'
                              : 'bg-blue-600 text-white'
                          }`}
                        >
                          {jenisMk}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">{row.kode_mk}</span>
                        {isAdmin && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {row.nama_lengkap} ({row.nim})
                          </span>
                        )}
                      </div>

                      <h4 className="text-sm sm:text-base font-bold text-slate-900">{row.judul_tugas}</h4>
                      <p className="text-xs text-slate-500 line-clamp-2">{row.deskripsi_tugas}</p>

                      <div className="pt-1 flex items-center gap-3 flex-wrap text-xs">
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {formatDateTime(row.tenggat_waktu)}
                        </span>
                        <span className={`font-semibold ${late ? 'text-red-600' : 'text-amber-600'}`}>
                          ({formatSisaWaktu(row.sisa_waktu_text, row.sisa_detik)})
                        </span>
                        <span className="text-slate-400">• Toleransi {row.batas_toleransi_hari} hari</span>
                      </div>
                    </div>

                    {/* Right badges & action */}
                    <div className="flex items-center gap-2 flex-wrap md:flex-col md:items-end shrink-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                            row.status_pengerjaan === 'Selesai'
                              ? 'bg-emerald-600 text-white'
                              : row.status_pengerjaan === 'Sedang Dikerjakan'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {row.status_pengerjaan === 'Selesai' && <CheckCircle2 className="h-3.5 w-3.5" />}
                          {row.status_pengerjaan}
                        </span>

                        {row.status_ketepatan && (
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              row.status_ketepatan === 'Tepat Waktu'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {row.status_ketepatan}
                            {Number(row.durasi_terlambat_menit) > 0 ? ` (+${row.durasi_terlambat_menit} mnt)` : ''}
                          </span>
                        )}

                        {row.is_locked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold text-white">
                            <Lock className="h-3 w-3" />
                            Terkunci
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[11px] text-slate-500">
                            <Unlock className="h-3 w-3" />
                            Terbuka
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenEdit(row)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          row.is_locked
                            ? 'border-red-600 bg-white text-red-600 hover:bg-red-600 hover:text-white'
                            : 'border-slate-800 bg-white text-slate-900 hover:bg-slate-900 hover:text-white'
                        }`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {row.is_locked ? 'Uji Edit Terkunci' : 'Update Status'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Catalog & Soft Delete Table */}
      <section className="rounded-2xl bg-white shadow-sm border border-slate-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Daftar Master Tugas (Soft Delete)</h3>
            <p className="text-xs text-slate-500">
              Tugas yang dihapus tetap tercatat di tabel <code className="font-mono">tugas</code> (<code className="font-mono">is_deleted = TRUE</code>) namun otomatis hilang dari view dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowDeleted((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {showDeleted ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showDeleted ? 'Sembunyikan Tugas Terhapus' : 'Tampilkan Tugas Terhapus'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-4 py-3 font-semibold">ID</th>
                <th className="px-4 py-3 font-semibold">Mata Kuliah</th>
                <th className="px-4 py-3 font-semibold">Judul Tugas</th>
                <th className="px-4 py-3 font-semibold">Tenggat</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {taskCatalog.map((t) => (
                <tr key={t.id_tugas} className={t.is_deleted ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50/70'}>
                  <td className="px-4 py-3 font-mono text-xs">{t.id_tugas}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="font-mono font-semibold text-slate-700">{t.kode_mk}</span> — {t.nama_mk}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800">{t.judul_tugas}</td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">{formatDateTime(t.tenggat_waktu)}</td>
                  <td className="px-4 py-3">
                    {t.is_deleted ? (
                      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                        Terhapus ({formatDateTime(t.waktu_dihapus)})
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        Aktif
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!t.is_deleted && (
                      <button
                        type="button"
                        onClick={() => handleSoftDelete(t)}
                        className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-600 hover:text-white transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Soft Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal: Update Submission */}
      {editRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Update Status Pengumpulan</h3>
                <p className="text-xs text-slate-500">
                  {editRow.judul_tugas} — {editRow.nama_lengkap} ({editRow.nim})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditRow(null)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSubmission} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Status Pengerjaan
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="Belum Dikerjakan">Belum Dikerjakan</option>
                  <option value="Sedang Dikerjakan">Sedang Dikerjakan</option>
                  <option value="Selesai">Selesai</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Simulasi Waktu Selesai (Opsional)
                </label>
                <input
                  type="datetime-local"
                  value={editWaktuSelesai}
                  onChange={(e) => setEditWaktuSelesai(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Kosongkan untuk memakai waktu server (<code className="font-mono">NOW()</code>). Isi tanggal melewati tenggat + toleransi ({editRow.batas_toleransi_hari} hari) untuk memicu auto-lock.
                </p>
              </div>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditRow(null)}
                  className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingSubmission}
                  className="rounded-full bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {savingSubmission ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Task */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Tambah Tugas Baru</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mata Kuliah</label>
                  <select
                    value={newTask.kode_mk}
                    onChange={(e) => setNewTask((p) => ({ ...p, kode_mk: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    required
                  >
                    {courses.map((mk) => (
                      <option key={mk.kode_mk} value={mk.kode_mk}>
                        {mk.kode_mk} — {mk.nama_mk}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
                  <select
                    value={newTask.kode_semester}
                    onChange={(e) => setNewTask((p) => ({ ...p, kode_semester: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    required
                  >
                    {semesters.map((s) => (
                      <option key={s.kode_semester} value={s.kode_semester}>
                        {s.kode_semester} (Sem {s.semester_ke}){s.is_active ? ' • Aktif' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Tugas</label>
                <input
                  type="text"
                  value={newTask.judul_tugas}
                  onChange={(e) => setNewTask((p) => ({ ...p, judul_tugas: e.target.value }))}
                  placeholder="Misal: Tugas 4: Query Optimization"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi Tugas</label>
                <textarea
                  rows={3}
                  value={newTask.deskripsi_tugas}
                  onChange={(e) => setNewTask((p) => ({ ...p, deskripsi_tugas: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tenggat Waktu</label>
                  <input
                    type="datetime-local"
                    value={newTask.tenggat_waktu}
                    onChange={(e) => setNewTask((p) => ({ ...p, tenggat_waktu: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Batas Toleransi (Hari)</label>
                  <input
                    type="number"
                    min="0"
                    value={newTask.batas_toleransi_hari}
                    onChange={(e) => setNewTask((p) => ({ ...p, batas_toleransi_hari: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creatingTask}
                  className="rounded-full bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {creatingTask ? 'Menyimpan...' : 'Simpan Tugas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
