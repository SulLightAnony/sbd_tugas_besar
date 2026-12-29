import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  CornerDownRight,
  Eye,
  EyeOff,
  MessageSquarePlus,
  MessageSquareText,
  Send,
  ThumbsUp,
  Trash2,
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

function initials(name) {
  if (!name) return '?';
  const p = String(name).trim().split(/\s+/);
  return p.length > 1 ? (p[0][0] + p[1][0]).toUpperCase() : p[0].slice(0, 2).toUpperCase();
}

export default function ForumDiskusiPage() {
  const { activeNim, isAdmin, students, refreshToken, refreshGlobalData } = useUser();
  const { showSuccess, showPgError } = useToast();

  const [courses, setCourses] = useState([]);
  const [selectedMk, setSelectedMk] = useState('');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [qForm, setQForm] = useState({
    kode_mk: '25TI2104',
    judul_diskusi: '',
    isi_konten: '',
  });

  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState('');

  const actorNim = isAdmin ? students[0]?.nim || '251524074' : activeNim;

  const fetchForum = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedMk) qs.set('kode_mk', selectedMk);
      qs.set('include_deleted', includeDeleted ? 'true' : 'false');
      const [mkRes, forumRes] = await Promise.all([
        client.get('/akademik/mata-kuliah'),
        client.get(`/forum/konten?${qs.toString()}`),
      ]);
      setCourses(Array.isArray(mkRes.data?.data) ? mkRes.data.data : []);
      setItems(Array.isArray(forumRes.data?.data) ? forumRes.data.data : []);
    } catch (err) {
      showPgError(err, 'Gagal Memuat Forum Diskusi');
    } finally {
      setLoading(false);
    }
  }, [selectedMk, includeDeleted, showPgError]);

  useEffect(() => {
    fetchForum();
  }, [fetchForum, refreshToken]);

  const threads = useMemo(() => {
    const byId = new Map();
    items.forEach((item) => {
      byId.set(item.id_konten, { ...item, children: [] });
    });
    const roots = [];
    byId.forEach((node) => {
      if (node.id_konten_induk && byId.has(node.id_konten_induk)) {
        byId.get(node.id_konten_induk).children.push(node);
      } else if (node.tipe_konten === 'Pertanyaan') {
        roots.push(node);
      }
    });
    return roots;
  }, [items]);

  const handleCreateQuestion = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await client.post('/forum/konten', {
        kode_mk: qForm.kode_mk,
        id_konten_induk: null,
        nim: actorNim,
        tipe_konten: 'Pertanyaan',
        judul_diskusi: qForm.judul_diskusi,
        isi_konten: qForm.isi_konten,
      });
      showSuccess('Pertanyaan baru berhasil diposting (reputasi otomatis diperbarui).');
      setQForm((p) => ({ ...p, judul_diskusi: '', isi_konten: '' }));
      fetchForum();
      refreshGlobalData();
    } catch (err) {
      showPgError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReply = async (e) => {
    e.preventDefault();
    if (!replyTarget || submitting) return;
    setSubmitting(true);
    try {
      await client.post('/forum/konten', {
        kode_mk: replyTarget.kode_mk,
        id_konten_induk: replyTarget.id_konten,
        nim: actorNim,
        tipe_konten: replyTarget.tipe_konten,
        judul_diskusi: null,
        isi_konten: replyText,
      });
      showSuccess(`${replyTarget.tipe_konten} berhasil dikirim.`);
      setReplyTarget(null);
      setReplyText('');
      fetchForum();
      refreshGlobalData();
    } catch (err) {
      showPgError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleUpvote = async (node) => {
    if (submitting) return;
    setSubmitting(true);
    const upvoters = Array.isArray(node.upvoter_nims) ? node.upvoter_nims : [];
    const hasVoted = upvoters.includes(actorNim);
    try {
      if (hasVoted) {
        await client.delete('/forum/upvote', {
          data: { id_konten: node.id_konten, nim: actorNim },
        });
        showSuccess('Upvote dibatalkan (poin viralitas penulis otomatis disesuaikan).');
      } else {
        await client.post('/forum/upvote', {
          id_konten: node.id_konten,
          nim: actorNim,
        });
        showSuccess('Upvote berhasil diberikan!');
      }
      fetchForum();
      refreshGlobalData();
    } catch (err) {
      showPgError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBestAnswer = async (idPertanyaan, idJawaban) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await client.post('/forum/jawaban-terbaik', {
        id_pertanyaan: idPertanyaan,
        id_jawaban: idJawaban,
        nim_penanya: actorNim,
      });
      showSuccess('Jawaban terbaik berhasil ditetapkan melalui sp_tetapkan_jawaban_terbaik().');
      fetchForum();
      refreshGlobalData();
    } catch (err) {
      showPgError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSoftDelete = async (idKonten) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await client.patch(`/forum/konten/${idKonten}/soft-delete`);
      showSuccess('Konten di-soft delete; trigger otomatis menghitung ulang reputasi.');
      fetchForum();
      refreshGlobalData();
    } catch (err) {
      showPgError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const renderVoteButton = (node) => {
    const upvoters = Array.isArray(node.upvoter_nims) ? node.upvoter_nims : [];
    const hasVoted = upvoters.includes(actorNim);
    const isOwn = node.nim === actorNim;
    return (
      <button
        type="button"
        onClick={() => handleToggleUpvote(node)}
        title={isOwn ? 'Klik untuk menguji trigger trg_cegah_self_vote' : 'Upvote / Batal Upvote'}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
          hasVoted
            ? 'border-blue-600 bg-blue-600 text-white'
            : isOwn
              ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
        }`}
      >
        <ThumbsUp className="h-3.5 w-3.5" />
        <span className="tabular-nums">{node.jumlah_upvote}</span>
        {isOwn && <span className="text-[10px] font-bold">(Uji Self-Vote)</span>}
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <MessageSquareText className="h-6 w-6 text-blue-600" />
            Forum Diskusi Akademik
          </h2>
          <div className="mt-2 flex items-center gap-1.5 flex-wrap">
            <SqlBadge label="chk_konten_hierarki" />
            <SqlBadge label="trg_cegah_self_vote" />
            <SqlBadge label="sp_tetapkan_jawaban_terbaik()" />
            <SqlBadge label="trg_update_reputasi_konten" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIncludeDeleted((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start"
        >
          {includeDeleted ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {includeDeleted ? 'Sembunyikan Terhapus' : 'Tampilkan Terhapus'}
        </button>
      </div>

      {/* Course Filter Pill Bar (P020-Overdose global.php pill style) */}
      <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-white p-1.5 shadow-sm border border-slate-100">
        <button
          type="button"
          onClick={() => setSelectedMk('')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            selectedMk === '' ? 'bg-blue-600 text-white shadow-sm' : 'text-blue-700 hover:bg-blue-50'
          }`}
        >
          Semua Mata Kuliah
        </button>
        {courses.map((mk) => (
          <button
            key={mk.kode_mk}
            type="button"
            onClick={() => setSelectedMk(mk.kode_mk)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              selectedMk === mk.kode_mk
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {mk.kode_mk} — {mk.nama_mk}
          </button>
        ))}
      </div>

      {isAdmin && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Mode Admin aktif. Aksi posting/upvote memakai NIM default <code className="font-mono font-semibold">{actorNim}</code>. Pilih mahasiswa di header untuk simulasi peran langsung.
        </div>
      )}

      {/* Create Question Card */}
      <section className="rounded-2xl bg-white shadow-sm border border-slate-100 p-5">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
          <MessageSquarePlus className="h-4 w-4 text-blue-600" />
          Buat Pertanyaan Baru
        </h3>
        <form onSubmit={handleCreateQuestion} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={qForm.kode_mk}
              onChange={(e) => setQForm((p) => ({ ...p, kode_mk: e.target.value }))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:bg-white focus:border-blue-500 focus:outline-none"
              required
            >
              {courses.map((mk) => (
                <option key={mk.kode_mk} value={mk.kode_mk}>
                  {mk.kode_mk} — {mk.nama_mk}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Judul diskusi akademik..."
              value={qForm.judul_diskusi}
              onChange={(e) => setQForm((p) => ({ ...p, judul_diskusi: e.target.value }))}
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:bg-white focus:border-blue-500 focus:outline-none"
              required
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <textarea
              rows={2}
              placeholder="Tulis pertanyaan Anda secara jelas..."
              value={qForm.isi_konten}
              onChange={(e) => setQForm((p) => ({ ...p, isi_konten: e.target.value }))}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:bg-white focus:border-blue-500 focus:outline-none"
              required
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 shrink-0 shadow-sm"
            >
              <Send className="h-3.5 w-3.5" />
              Posting
            </button>
          </div>
        </form>
      </section>

      {/* Nested Threads */}
      {loading ? (
        <div className="rounded-2xl bg-white shadow-sm border border-slate-100 p-10 text-center text-sm text-slate-500">
          Memuat diskusi...
        </div>
      ) : threads.length === 0 ? (
        <div className="rounded-2xl bg-white shadow-sm border border-slate-100 p-10 text-center text-sm text-slate-500">
          Belum ada diskusi pada filter ini.
        </div>
      ) : (
        <div className="space-y-5">
          {threads.map((q) => (
            <article
              key={q.id_konten}
              className={`rounded-2xl shadow-sm border overflow-hidden ${
                q.is_deleted ? 'bg-slate-50 border-slate-200 opacity-75' : 'bg-white border-slate-100'
              }`}
            >
              {/* Question Block */}
              <div className="p-5">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className="h-10 w-10 rounded-full bg-[#1e293b] text-white flex items-center justify-center text-xs font-bold shrink-0">
                      {initials(q.nama_lengkap)}
                    </div>
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="rounded-full bg-blue-600 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
                          {q.kode_mk}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          Pertanyaan #{q.id_konten}
                        </span>
                        {q.is_deleted && (
                          <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                            Terhapus
                          </span>
                        )}
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900">{q.judul_diskusi}</h3>
                      <p className="text-xs text-slate-500">
                        <strong className="text-slate-700">{q.nama_lengkap}</strong> ({q.nim}) • {formatDateTime(q.waktu_dibuat)}
                      </p>
                      <p className="pt-1 text-sm text-slate-700 leading-relaxed">{q.isi_konten}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {renderVoteButton(q)}
                    {!q.is_deleted && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget({
                              id_konten: q.id_konten,
                              tipe_konten: 'Jawaban',
                              kode_mk: q.kode_mk,
                              label: `Tulis Jawaban untuk Pertanyaan #${q.id_konten}`,
                            });
                            setReplyText('');
                          }}
                          className="rounded-full border border-slate-800 bg-white px-3.5 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-900 hover:text-white transition-colors"
                        >
                          Jawab
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSoftDelete(q.id_konten)}
                          className="rounded-full border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-600 hover:text-white transition-colors"
                          title="Soft Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {replyTarget?.id_konten === q.id_konten && (
                  <form onSubmit={handleSubmitReply} className="mt-4 ml-12 rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-700">{replyTarget.label}</p>
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Tulis jawaban Anda..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      required
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReplyTarget(null)}
                        className="rounded-full border border-slate-300 bg-white px-3.5 py-1 text-xs font-semibold text-slate-600"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="rounded-full bg-blue-600 px-4 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        Kirim Jawaban
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Answers Block */}
              {q.children.length > 0 && (
                <div className="border-t border-slate-100 bg-slate-50/70 divide-y divide-slate-200/70">
                  {q.children.map((ans) => (
                    <div key={ans.id_konten} className="p-4 pl-6 sm:pl-12 space-y-3">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          <div className="h-8 w-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                            {initials(ans.nama_lengkap)}
                          </div>
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-xs text-slate-900">{ans.nama_lengkap}</span>
                              <span className="font-mono text-[11px] text-slate-500">({ans.nim})</span>
                              {ans.is_helpful && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Jawaban Terbaik
                                </span>
                              )}
                              {ans.is_deleted && (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                                  Terhapus
                                </span>
                              )}
                              <span className="text-[11px] text-slate-400">{formatDateTime(ans.waktu_dibuat)}</span>
                            </div>
                            <p className="text-sm text-slate-800 leading-relaxed">{ans.isi_konten}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {renderVoteButton(ans)}
                          {!ans.is_deleted && ans.tipe_konten === 'Jawaban' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleBestAnswer(q.id_konten, ans.id_konten)}
                                className="inline-flex items-center gap-1 rounded-full border border-emerald-600 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-600 hover:text-white transition-colors"
                              >
                                <Award className="h-3.5 w-3.5" />
                                Tandai Terbaik
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTarget({
                                    id_konten: ans.id_konten,
                                    tipe_konten: 'Komentar',
                                    kode_mk: ans.kode_mk,
                                    label: `Komentar pada Jawaban #${ans.id_konten}`,
                                  });
                                  setReplyText('');
                                }}
                                className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                Komentar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSoftDelete(ans.id_konten)}
                                className="rounded-full border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-600 hover:text-white transition-colors"
                                title="Soft Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {replyTarget?.id_konten === ans.id_konten && (
                        <form onSubmit={handleSubmitReply} className="ml-10 rounded-2xl bg-white border border-slate-200 p-3 space-y-2">
                          <p className="text-xs font-semibold text-slate-700">{replyTarget.label}</p>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder="Tulis komentar..."
                              className="flex-1 rounded-full border border-slate-300 bg-slate-50 px-4 py-2 text-xs focus:bg-white focus:border-blue-500 focus:outline-none"
                              required
                            />
                            <button
                              type="submit"
                              disabled={submitting}
                              className="h-9 w-9 rounded-full bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 shrink-0"
                              title="Kirim komentar"
                            >
                              <Send className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Comments */}
                      {ans.children.length > 0 && (
                        <div className="ml-8 pl-4 border-l-2 border-slate-200 space-y-2">
                          {ans.children.map((cmt) => (
                            <div
                              key={cmt.id_konten}
                              className="rounded-xl bg-white border border-slate-200/80 p-3 flex items-start justify-between gap-2"
                            >
                              <div className="space-y-0.5 flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 flex-wrap">
                                  <CornerDownRight className="h-3 w-3 text-slate-400" />
                                  <strong className="text-slate-800">{cmt.nama_lengkap}</strong>
                                  <span className="font-mono">({cmt.nim})</span>
                                  <span>• {formatDateTime(cmt.waktu_dibuat)}</span>
                                  {cmt.is_deleted && (
                                    <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700">
                                      Terhapus
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-700 pl-4">{cmt.isi_konten}</p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {renderVoteButton(cmt)}
                                {!cmt.is_deleted && (
                                  <button
                                    type="button"
                                    onClick={() => handleSoftDelete(cmt.id_konten)}
                                    className="rounded-full p-1 text-red-500 hover:bg-red-50"
                                    title="Soft Delete"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
