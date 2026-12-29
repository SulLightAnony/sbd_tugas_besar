import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  BookOpenCheck,
  Check,
  ClipboardCheck,
  Database,
  GraduationCap,
  Menu,
  MessageSquareText,
  RotateCcw,
  Shield,
  User,
  X,
} from 'lucide-react';
import client from '../api/client';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';

const NAV_ITEMS = [
  { id: 'tugas', label: 'Dashboard & Tugas', icon: BookOpenCheck },
  { id: 'forum', label: 'Forum Diskusi', icon: MessageSquareText },
  { id: 'peringkat', label: 'Papan Peringkat', icon: Award },
  { id: 'presensi', label: 'Lupa Presensi & PJ', icon: ClipboardCheck },
  { id: 'akademik', label: 'Akademik & Nilai', icon: GraduationCap },
];

function getInitials(name) {
  if (!name) return 'AD';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function Layout({ activePage, onNavigate, children }) {
  const { students, activeNim, setActiveNim, activeUser, isAdmin, refreshToken, refreshGlobalData } = useUser();
  const { showSuccess, showPgError } = useToast();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loadingNotif, setLoadingNotif] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const notifRef = useRef(null);

  const fetchNotifications = useCallback(async () => {
    if (!activeNim) return;
    setLoadingNotif(true);
    try {
      const url = isAdmin ? '/tugas/notifikasi' : `/tugas/notifikasi?nim=${encodeURIComponent(activeNim)}`;
      const res = await client.get(url);
      setNotifications(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      // silent during background poll
    } finally {
      setLoadingNotif(false);
    }
  }, [activeNim, isAdmin]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications, refreshToken]);

  useEffect(() => {
    function handleOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    }
    if (notifOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkRead = async (idNotifikasi) => {
    try {
      await client.patch(`/tugas/notifikasi/${idNotifikasi}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id_notifikasi === idNotifikasi ? { ...n, is_read: true } : n))
      );
      showSuccess('Notifikasi ditandai dibaca.');
    } catch (err) {
      showPgError(err);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      const res = await client.post('/system/reset-demo');
      showSuccess(res.data?.message || 'Database demo berhasil direset.', 'Reset Berhasil');
      setResetModalOpen(false);
      refreshGlobalData();
    } catch (err) {
      showPgError(err, 'Gagal Reset Database');
    } finally {
      setResetting(false);
    }
  };

  const formatDateTime = (val) => {
    if (!val) return '-';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="h-screen w-full overflow-hidden flex bg-[#f8fafc] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* P020-Overdose Sidebar (#1e293b, 260px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[260px] shrink-0 bg-[#1e293b] text-[#f8fafc] flex flex-col transform transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="px-5 py-4 border-b border-slate-500/25 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('tugas')}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-sm">
              <Database className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight text-white leading-tight">
                Overdose
              </span>
              <span className="block font-mono text-[11px] text-slate-400">
                db_akademik_kelas
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-[#334155] hover:text-white"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto sidebar-nav-scroll p-3">
          <nav className="flex flex-col gap-1" aria-label="Menu utama">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 rounded-[10px] px-4 py-3 text-sm font-medium transition-colors text-left ${
                    isActive
                      ? 'bg-[#334155] text-[#f8fafc]'
                      : 'text-[#94a3b8] hover:bg-[#334155] hover:text-[#f8fafc]'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-slate-500/25 shrink-0 space-y-2">
          <div className="rounded-[10px] bg-white/5 px-3.5 py-2.5 text-[11px] text-slate-300 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">PostgreSQL</span>
              <span className="font-mono text-emerald-400 font-semibold">18 • Raw SQL</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Semester Aktif</span>
              <span className="font-mono text-white font-semibold">20261 (Sem 3)</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="w-full flex items-center gap-3 rounded-[10px] px-4 py-2.5 text-sm font-medium text-red-300 hover:bg-red-500/15 hover:text-red-200 transition-colors"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>Reset Demo DB</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
        {/* P020-Overdose White Topbar (65px) */}
        <header className="sticky top-0 z-30 min-h-[65px] bg-white border-b border-slate-200 px-4 lg:px-6 py-2 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden h-10 w-10 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100"
              aria-label="Buka navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* User Switcher Pill */}
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 pl-3 pr-2 py-1.5">
              {isAdmin ? (
                <Shield className="h-4 w-4 text-blue-600 shrink-0" aria-hidden="true" />
              ) : (
                <User className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
              )}
              <label htmlFor="user-switcher" className="sr-only">
                Pilih pengguna aktif
              </label>
              <select
                id="user-switcher"
                value={activeNim}
                onChange={(e) => setActiveNim(e.target.value)}
                className="bg-transparent text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none max-w-[230px] sm:max-w-[340px] truncate cursor-pointer"
              >
                <option value="ADMIN">Admin Akademik (Semua Data)</option>
                {students.map((m) => {
                  const pjLabel =
                    Array.isArray(m.pj_courses) && m.pj_courses.length > 0
                      ? ` • PJ ${m.pj_courses.map((c) => c.kode_mk).join(', ')}`
                      : '';
                  return (
                    <option key={m.nim} value={m.nim}>
                      {m.nama_lengkap} ({m.nim}){pjLabel}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Active Role Badges */}
            {activeUser && !isAdmin && (
              <div className="hidden md:flex items-center gap-1.5">
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  Kelas {activeUser.kelas}
                </span>
                {activeUser.pj_courses.length > 0 ? (
                  <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-slate-900">
                    PJ {activeUser.pj_courses.map((c) => c.kode_mk).join(', ')}
                  </span>
                ) : (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                    Reguler
                  </span>
                )}
              </div>
            )}
            {isAdmin && (
              <span className="hidden md:inline-flex rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-white">
                Admin Akademik
              </span>
            )}
          </div>

          {/* Topbar Right: Notification Bell + Reset + Avatar Circle */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  fetchNotifications();
                }}
                className="relative h-10 w-10 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                aria-label="Notifikasi"
                title="Notifikasi"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#ef4444] px-1 text-[10px] font-bold text-white border-2 border-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[340px] sm:w-[370px] rounded-2xl bg-white shadow-xl border border-slate-100 z-50 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                    <div>
                      <strong className="text-sm text-slate-900">Notifikasi</strong>
                      <p className="text-[11px] text-slate-500">
                        {isAdmin ? 'Semua mahasiswa' : activeUser?.nama_lengkap || activeNim} • {unreadCount} belum dibaca
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label="Tutup panel notifikasi"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                    {loadingNotif ? (
                      <div className="p-4 text-center text-xs text-slate-500">Memuat notifikasi...</div>
                    ) : notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Belum ada notifikasi untuk pengguna ini.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id_notifikasi}
                          className={`p-3.5 text-xs ${n.is_read ? 'bg-white' : 'bg-blue-50/50'}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="rounded-full bg-blue-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-700">
                                  {n.jenis_notifikasi}
                                </span>
                                {isAdmin && (
                                  <span className="font-mono text-[10px] text-slate-500">{n.nim}</span>
                                )}
                                <span className="text-[10px] text-slate-400">
                                  {formatDateTime(n.waktu_dibuat)}
                                </span>
                              </div>
                              <p className="mt-1 font-semibold text-slate-900">{n.judul_notifikasi}</p>
                              <p className="mt-0.5 text-slate-600 leading-relaxed">{n.isi_notifikasi}</p>
                            </div>
                            {!n.is_read && (
                              <button
                                type="button"
                                onClick={() => handleMarkRead(n.id_notifikasi)}
                                className="inline-flex items-center gap-1 shrink-0 rounded-full border border-blue-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-blue-700 hover:bg-blue-600 hover:text-white transition-colors"
                              >
                                <Check className="h-3 w-3" />
                                Tandai Dibaca
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setResetModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-600 hover:text-white transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo DB
            </button>

            {/* User Avatar Circle matching P020-Overdose */}
            <div
              className="h-[38px] w-[38px] rounded-full border-2 border-slate-200 bg-[#1e293b] text-white flex items-center justify-center text-xs font-bold select-none"
              title={activeUser?.nama_lengkap || 'Admin Akademik'}
            >
              {getInitials(activeUser?.nama_lengkap)}
            </div>
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* P020-Overdose Style Centered Confirm Modal */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl p-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Reset Database Demo?</h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              Seluruh tabel, sequence, dan seed data akan dikembalikan ke kondisi awal melalui{' '}
              <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">init_schema.sql</code>.
            </p>
            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                disabled={resetting}
                className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resetting}
                className="flex-1 rounded-full bg-[#ef4444] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-60"
              >
                {resetting ? 'Mereset...' : 'Ya, Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
