import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Flame, ShieldCheck, Trophy } from 'lucide-react';
import client from '../api/client';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';
import SqlBadge from '../components/SqlBadge';

const SORT_TABS = [
  { id: 'keaktifan', label: 'Keaktifan', rankKey: 'peringkat_keaktifan', pointKey: 'poin_keaktifan' },
  { id: 'kepercayaan', label: 'Kepercayaan', rankKey: 'peringkat_kepercayaan', pointKey: 'poin_kepercayaan' },
  { id: 'viralitas', label: 'Viralitas', rankKey: 'peringkat_viralitas', pointKey: 'poin_viralitas' },
];

function initials(name) {
  if (!name) return '?';
  const p = String(name).trim().split(/\s+/);
  return p.length > 1 ? (p[0][0] + p[1][0]).toUpperCase() : p[0].slice(0, 2).toUpperCase();
}

export default function PapanPeringkatPage() {
  const { activeNim, refreshToken } = useUser();
  const { showPgError } = useToast();

  const [rows, setRows] = useState([]);
  const [activeTab, setActiveTab] = useState('keaktifan');
  const [loading, setLoading] = useState(true);

  const fetchLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await client.get('/forum/leaderboard');
      setRows(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      showPgError(err, 'Gagal Memuat Papan Peringkat');
    } finally {
      setLoading(false);
    }
  }, [showPgError]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard, refreshToken]);

  const currentTab = SORT_TABS.find((t) => t.id === activeTab) || SORT_TABS[0];

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      const rankDiff = Number(a[currentTab.rankKey] || 999) - Number(b[currentTab.rankKey] || 999);
      if (rankDiff !== 0) return rankDiff;
      return String(a.nim).localeCompare(String(b.nim));
    });
  }, [rows, currentTab]);

  return (
    <div className="space-y-5">
      {/* P020-Overdose Dark Slate Banner */}
      <div
        className="rounded-2xl text-white shadow-sm p-5 sm:p-6 flex items-center justify-between gap-4"
        style={{ background: 'linear-gradient(135deg, #1e293b, #334155)' }}
      >
        <div className="flex items-start gap-4">
          <div className="h-12 w-12 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
            <Trophy className="h-6 w-6 text-amber-400" />
          </div>
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-semibold text-slate-200 mb-1.5">
              Controlled Denormalization • Trigger UPSERT
            </span>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Papan Peringkat & Reputasi</h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              Tiga peringkat kategori dihitung dinamis dengan fungsi jendela <code className="font-mono text-white">RANK()</code> pada <code className="font-mono text-white">vw_papan_peringkat_mahasiswa</code>.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <SqlBadge label="vw_papan_peringkat_mahasiswa" />
        <SqlBadge label="reputasi_mahasiswa" />
        <SqlBadge label="trg_update_reputasi_konten" />
        <SqlBadge label="trg_update_reputasi_upvote" />
      </div>

      {/* 3 Point-Rule Legend Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white shadow-sm border border-slate-100 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">Keaktifan</p>
            <p className="mt-1 text-sm font-bold text-slate-900">Pertanyaan +2 • Jawaban +5 • Komentar +1</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Gelar <strong className="text-blue-700">Aktif</strong>: ≥ 50 konten atau ≥ 100 poin
            </p>
          </div>
          <div className="h-11 w-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Award className="h-5 w-5" />
          </div>
        </div>
        <div className="rounded-2xl bg-white shadow-sm border border-slate-100 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">Kepercayaan</p>
            <p className="mt-1 text-sm font-bold text-slate-900">Jawaban Terbaik +10 poin</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Gelar <strong className="text-emerald-700">Terpercaya</strong>: ≥ 30 helpful atau ≥ 300 poin
            </p>
          </div>
          <div className="h-11 w-11 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>
        <div className="rounded-2xl bg-white shadow-sm border border-slate-100 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">Viralitas</p>
            <p className="mt-1 text-sm font-bold text-slate-900">Upvote Diterima +3 poin</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Gelar <strong className="text-amber-700">Populer</strong>: ≥ 30 upvote atau ≥ 90 poin
            </p>
          </div>
          <div className="h-11 w-11 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Flame className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Category Ranking Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-white p-1.5 shadow-sm border border-slate-100">
        {SORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === t.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-blue-700 hover:bg-blue-50'
            }`}
          >
            Peringkat {t.label}
          </button>
        ))}
      </div>

      {/* 3-Category Ranking Table */}
      <section className="rounded-2xl bg-white shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-4 py-3.5 font-semibold text-center">Rank ({currentTab.label})</th>
                <th className="px-4 py-3.5 font-semibold">Mahasiswa</th>
                <th className="px-4 py-3.5 font-semibold text-center">Keaktifan</th>
                <th className="px-4 py-3.5 font-semibold text-center">Kepercayaan</th>
                <th className="px-4 py-3.5 font-semibold text-center">Viralitas</th>
                <th className="px-4 py-3.5 font-semibold">Gelar / Badge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    Memuat papan peringkat...
                  </td>
                </tr>
              ) : sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    Belum ada data reputasi.
                  </td>
                </tr>
              ) : (
                sortedRows.map((row) => {
                  const isMe = row.nim === activeNim;
                  const rankVal = Number(row[currentTab.rankKey] || 0);
                  return (
                    <tr key={row.nim} className={isMe ? 'bg-blue-50/40' : 'hover:bg-slate-50/80'}>
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-bold ${
                            rankVal === 1
                              ? 'bg-amber-400 text-slate-900'
                              : rankVal === 2
                                ? 'bg-slate-300 text-slate-900'
                                : rankVal === 3
                                  ? 'bg-amber-700 text-white'
                                  : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {rankVal}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-[#1e293b] text-white flex items-center justify-center text-xs font-bold shrink-0">
                            {initials(row.nama_lengkap)}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-slate-900">{row.nama_lengkap}</p>
                              {isMe && (
                                <span className="rounded-full bg-slate-700 px-2 py-0.5 text-[10px] font-semibold text-white">
                                  Akun Saya
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-xs text-slate-500">
                              {row.nim} • Kelas {row.kelas}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center tabular-nums">
                        <div className="font-mono font-bold text-blue-700">{row.poin_keaktifan}</div>
                        <div className="text-[11px] text-slate-500">
                          Rank #{row.peringkat_keaktifan} • {row.total_kontribusi} konten
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center tabular-nums">
                        <div className="font-mono font-bold text-emerald-700">{row.poin_kepercayaan}</div>
                        <div className="text-[11px] text-slate-500">
                          Rank #{row.peringkat_kepercayaan} • {row.total_helpful} helpful
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center tabular-nums">
                        <div className="font-mono font-bold text-amber-700">{row.poin_viralitas}</div>
                        <div className="text-[11px] text-slate-500">
                          Rank #{row.peringkat_viralitas} • {row.total_upvote} upvote
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {row.gelar_keaktifan && (
                            <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                              {row.gelar_keaktifan}
                            </span>
                          )}
                          {row.gelar_kepercayaan && (
                            <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                              {row.gelar_kepercayaan}
                            </span>
                          )}
                          {row.gelar_viralitas && (
                            <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold text-slate-900">
                              {row.gelar_viralitas}
                            </span>
                          )}
                          {!row.gelar_keaktifan && !row.gelar_kepercayaan && !row.gelar_viralitas && (
                            <span className="text-xs text-slate-400">Belum mencapai ambang</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
