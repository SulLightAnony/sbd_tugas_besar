-- =============================================================================
-- SISTEM MANAJEMEN AKADEMIK TINGKAT KELAS (db_akademik_kelas)
-- File    : database/init_schema.sql
-- Purpose : Complete idempotent schema reset, DDL (9 sequences, 14 tables,
--           indexes), PL/pgSQL (3 functions, 3 procedures, 5 trigger functions
--           / 6 trigger bindings), 4 views, and complete seed data.
-- Engine  : PostgreSQL 18+
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. SCHEMA RESET (IDEMPOTENT)
-- -----------------------------------------------------------------------------
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;

-- -----------------------------------------------------------------------------
-- 2. SEQUENCES (9)
-- -----------------------------------------------------------------------------
CREATE SEQUENCE seq_peserta_kelas       START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE seq_tugas               START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE seq_pengumpulan_tugas   START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE seq_notifikasi          START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE seq_konten_forum        START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE seq_upvote_forum        START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE seq_pertemuan           START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE seq_pengajuan_presensi  START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE seq_log_validasi        START WITH 1 INCREMENT BY 1;

-- -----------------------------------------------------------------------------
-- 3. TABLES (14) & INDEXES
-- -----------------------------------------------------------------------------

-- 3.1 mahasiswa
CREATE TABLE mahasiswa (
    nim           VARCHAR(10)  PRIMARY KEY,
    nama_lengkap  VARCHAR(100) NOT NULL,
    email         VARCHAR(60)  NOT NULL,
    angkatan      SMALLINT     NOT NULL CHECK (angkatan > 2000),
    kelas         VARCHAR(10)  NOT NULL,
    waktu_dibuat  TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_mahasiswa_email UNIQUE (email)
);

-- 3.2 semester
CREATE TABLE semester (
    kode_semester   VARCHAR(8) PRIMARY KEY,
    tahun_ajaran    VARCHAR(9) NOT NULL,
    semester_ke     SMALLINT   NOT NULL CHECK (semester_ke BETWEEN 1 AND 8),
    tanggal_mulai   DATE       NOT NULL,
    tanggal_selesai DATE       NOT NULL,
    is_active       BOOLEAN    NOT NULL DEFAULT FALSE,
    CONSTRAINT chk_semester_tanggal CHECK (tanggal_selesai > tanggal_mulai)
);

CREATE UNIQUE INDEX uq_semester_aktif_tunggal
    ON semester (is_active)
    WHERE is_active = TRUE;

-- 3.3 mata_kuliah
CREATE TABLE mata_kuliah (
    kode_mk   VARCHAR(10) PRIMARY KEY,
    nama_mk   VARCHAR(60) NOT NULL,
    sks       SMALLINT    NOT NULL CHECK (sks > 0),
    jenis_mk  VARCHAR(10) NOT NULL CHECK (jenis_mk IN ('Teori', 'Praktek'))
);

-- 3.4 skala_ip
CREATE TABLE skala_ip (
    huruf_mutu  VARCHAR(3)   PRIMARY KEY,
    nilai_min   NUMERIC(5,2) NOT NULL CHECK (nilai_min BETWEEN 0 AND 100),
    nilai_max   NUMERIC(5,2) NOT NULL CHECK (nilai_max BETWEEN 0 AND 100),
    bobot_mutu  NUMERIC(3,2) NOT NULL CHECK (bobot_mutu BETWEEN 0 AND 4),
    CONSTRAINT chk_skala_ip_rentang CHECK (nilai_max >= nilai_min)
);

-- 3.5 peserta_kelas (3NF: bobot_mutu intentionally NOT stored here)
CREATE TABLE peserta_kelas (
    id_peserta     INT          PRIMARY KEY DEFAULT nextval('seq_peserta_kelas'),
    nim            VARCHAR(10)  NOT NULL REFERENCES mahasiswa(nim),
    kode_mk        VARCHAR(10)  NOT NULL REFERENCES mata_kuliah(kode_mk),
    kode_semester  VARCHAR(8)   NOT NULL REFERENCES semester(kode_semester),
    huruf_mutu     VARCHAR(3)   NULL     REFERENCES skala_ip(huruf_mutu),
    peran_kelas    VARCHAR(10)  NOT NULL DEFAULT 'Reguler' CHECK (peran_kelas IN ('Reguler', 'PJ')),
    nilai_angka    NUMERIC(5,2) NULL     CHECK (nilai_angka BETWEEN 0 AND 100),
    CONSTRAINT uq_peserta_kelas_mk_sem UNIQUE (nim, kode_mk, kode_semester)
);

-- 3.6 tugas
CREATE TABLE tugas (
    id_tugas              INT          PRIMARY KEY DEFAULT nextval('seq_tugas'),
    kode_mk               VARCHAR(10)  NOT NULL REFERENCES mata_kuliah(kode_mk),
    kode_semester         VARCHAR(8)   NOT NULL REFERENCES semester(kode_semester),
    judul_tugas           VARCHAR(200) NOT NULL,
    deskripsi_tugas       TEXT         NOT NULL,
    tanggal_diberikan     TIMESTAMP    NOT NULL DEFAULT NOW(),
    tenggat_waktu         TIMESTAMP    NOT NULL,
    batas_toleransi_hari  SMALLINT     NOT NULL DEFAULT 7 CHECK (batas_toleransi_hari >= 0),
    is_deleted            BOOLEAN      NOT NULL DEFAULT FALSE,
    waktu_dihapus         TIMESTAMP    NULL,
    CONSTRAINT chk_tugas_tenggat CHECK (tenggat_waktu > tanggal_diberikan)
);

CREATE INDEX idx_tugas_aktif_tenggat
    ON tugas (kode_semester, is_deleted, tenggat_waktu);

-- 3.7 pengumpulan_tugas
CREATE TABLE pengumpulan_tugas (
    id_pengumpulan          INT          PRIMARY KEY DEFAULT nextval('seq_pengumpulan_tugas'),
    id_tugas                INT          NOT NULL REFERENCES tugas(id_tugas),
    nim                     VARCHAR(10)  NOT NULL REFERENCES mahasiswa(nim),
    status_pengerjaan       VARCHAR(20)  NOT NULL DEFAULT 'Belum Dikerjakan'
                            CHECK (status_pengerjaan IN ('Belum Dikerjakan', 'Sedang Dikerjakan', 'Selesai')),
    durasi_terlambat_menit  INT          NOT NULL DEFAULT 0 CHECK (durasi_terlambat_menit >= 0),
    is_locked               BOOLEAN      NOT NULL DEFAULT FALSE,
    waktu_selesai           TIMESTAMP    NULL,
    status_ketepatan        VARCHAR(15)  NULL CHECK (status_ketepatan IN ('Tepat Waktu', 'Terlambat')),
    CONSTRAINT uq_pengumpulan_tugas_nim UNIQUE (id_tugas, nim)
);

-- 3.8 notifikasi
CREATE TABLE notifikasi (
    id_notifikasi     INT          PRIMARY KEY DEFAULT nextval('seq_notifikasi'),
    nim               VARCHAR(10)  NOT NULL REFERENCES mahasiswa(nim),
    id_tugas          INT          NULL     REFERENCES tugas(id_tugas),
    jenis_notifikasi  VARCHAR(20)  NOT NULL CHECK (jenis_notifikasi IN ('tugas_baru', 'reminder_h1', 'terlambat', 'presensi')),
    judul_notifikasi  VARCHAR(100) NOT NULL,
    isi_notifikasi    TEXT         NOT NULL,
    is_read           BOOLEAN      NOT NULL DEFAULT FALSE,
    waktu_dibuat      TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_notifikasi_dedup UNIQUE (nim, id_tugas, jenis_notifikasi)
);

-- 3.9 konten_forum
CREATE TABLE konten_forum (
    id_konten        INT          PRIMARY KEY DEFAULT nextval('seq_konten_forum'),
    kode_mk          VARCHAR(10)  NOT NULL REFERENCES mata_kuliah(kode_mk),
    id_konten_induk  INT          NULL     REFERENCES konten_forum(id_konten),
    nim              VARCHAR(10)  NOT NULL REFERENCES mahasiswa(nim),
    tipe_konten      VARCHAR(15)  NOT NULL CHECK (tipe_konten IN ('Pertanyaan', 'Jawaban', 'Komentar')),
    isi_konten       TEXT         NOT NULL,
    is_helpful       BOOLEAN      NOT NULL DEFAULT FALSE,
    is_deleted       BOOLEAN      NOT NULL DEFAULT FALSE,
    waktu_dibuat     TIMESTAMP    NOT NULL DEFAULT NOW(),
    judul_diskusi    VARCHAR(100) NULL,
    waktu_diubah     TIMESTAMP    NULL,
    CONSTRAINT chk_konten_hierarki CHECK (
        (tipe_konten = 'Pertanyaan' AND id_konten_induk IS NULL AND judul_diskusi IS NOT NULL)
        OR (tipe_konten IN ('Jawaban', 'Komentar') AND id_konten_induk IS NOT NULL AND judul_diskusi IS NULL)
    ),
    CONSTRAINT chk_helpful_hanya_jawaban CHECK (
        NOT is_helpful OR tipe_konten = 'Jawaban'
    )
);

CREATE INDEX idx_forum_mk_induk
    ON konten_forum (kode_mk, id_konten_induk, is_deleted);

-- 3.10 upvote_forum
CREATE TABLE upvote_forum (
    id_upvote     INT         PRIMARY KEY DEFAULT nextval('seq_upvote_forum'),
    id_konten     INT         NOT NULL REFERENCES konten_forum(id_konten),
    nim           VARCHAR(10) NOT NULL REFERENCES mahasiswa(nim),
    waktu_dibuat  TIMESTAMP   NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_upvote_konten_nim UNIQUE (id_konten, nim)
);

-- 3.11 reputasi_mahasiswa
CREATE TABLE reputasi_mahasiswa (
    nim                VARCHAR(10) PRIMARY KEY REFERENCES mahasiswa(nim),
    total_kontribusi   INT         NOT NULL DEFAULT 0,
    poin_keaktifan     INT         NOT NULL DEFAULT 0,
    total_helpful      INT         NOT NULL DEFAULT 0,
    poin_kepercayaan   INT         NOT NULL DEFAULT 0,
    total_upvote       INT         NOT NULL DEFAULT 0,
    poin_viralitas     INT         NOT NULL DEFAULT 0,
    waktu_diubah       TIMESTAMP   NOT NULL DEFAULT NOW(),
    gelar_keaktifan    VARCHAR(20) NULL,
    gelar_kepercayaan  VARCHAR(20) NULL,
    gelar_viralitas    VARCHAR(20) NULL
);

-- 3.12 pertemuan
CREATE TABLE pertemuan (
    id_pertemuan       INT          PRIMARY KEY DEFAULT nextval('seq_pertemuan'),
    kode_mk            VARCHAR(10)  NOT NULL REFERENCES mata_kuliah(kode_mk),
    kode_semester      VARCHAR(8)   NOT NULL REFERENCES semester(kode_semester),
    pertemuan_ke       SMALLINT     NOT NULL CHECK (pertemuan_ke BETWEEN 1 AND 16),
    tanggal_pertemuan  DATE         NOT NULL,
    topik              VARCHAR(100) NOT NULL,
    CONSTRAINT uq_pertemuan_mk_sem_ke UNIQUE (kode_mk, kode_semester, pertemuan_ke)
);

-- 3.13 pengajuan_presensi
CREATE TABLE pengajuan_presensi (
    id_pengajuan      INT         PRIMARY KEY DEFAULT nextval('seq_pengajuan_presensi'),
    id_pertemuan      INT         NOT NULL REFERENCES pertemuan(id_pertemuan),
    nim               VARCHAR(10) NOT NULL REFERENCES mahasiswa(nim),
    nim_validator     VARCHAR(10) NULL     REFERENCES mahasiswa(nim),
    waktu_pengajuan   TIMESTAMP   NOT NULL DEFAULT NOW(),
    alasan_pengajuan  TEXT        NOT NULL,
    status_pengajuan  VARCHAR(15) NOT NULL DEFAULT 'Menunggu'
                      CHECK (status_pengajuan IN ('Menunggu', 'Disetujui', 'Ditolak')),
    alasan_penolakan  TEXT        NULL,
    waktu_validasi    TIMESTAMP   NULL,
    CONSTRAINT uq_presensi_pertemuan_nim UNIQUE (id_pertemuan, nim)
);

CREATE INDEX idx_presensi_status_nim
    ON pengajuan_presensi (nim, status_pengajuan);

-- 3.14 log_validasi_presensi
CREATE TABLE log_validasi_presensi (
    id_log            INT         PRIMARY KEY DEFAULT nextval('seq_log_validasi'),
    id_pengajuan      INT         NOT NULL REFERENCES pengajuan_presensi(id_pengajuan),
    nim_validator     VARCHAR(10) NOT NULL REFERENCES mahasiswa(nim),
    status_lama       VARCHAR(15) NOT NULL,
    status_baru       VARCHAR(15) NOT NULL,
    waktu_aksi        TIMESTAMP   NOT NULL DEFAULT NOW(),
    catatan_validasi  TEXT        NULL
);

-- -----------------------------------------------------------------------------
-- 4. FUNCTIONS (3)
-- -----------------------------------------------------------------------------

-- 4.1 fn_konversi_mutu: Konversi nilai angka (0-100) menjadi huruf_mutu & bobot_mutu
CREATE OR REPLACE FUNCTION fn_konversi_mutu(p_nilai_angka NUMERIC)
RETURNS TABLE(huruf_mutu VARCHAR(3), bobot_mutu NUMERIC(3,2))
LANGUAGE plpgsql
AS $$
DECLARE
    v_nilai_bulat NUMERIC(5,2);
BEGIN
    IF p_nilai_angka IS NULL OR p_nilai_angka < 0 OR p_nilai_angka > 100 THEN
        RAISE EXCEPTION 'Nilai harus berada di rentang 0-100'
            USING ERRCODE = '22003';
    END IF;

    v_nilai_bulat := ROUND(p_nilai_angka, 2);

    RETURN QUERY
    SELECT s.huruf_mutu, s.bobot_mutu
    FROM skala_ip s
    WHERE v_nilai_bulat BETWEEN s.nilai_min AND s.nilai_max
    ORDER BY s.bobot_mutu DESC
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Skala IP untuk nilai angka % tidak ditemukan pada tabel skala_ip', p_nilai_angka;
    END IF;
END;
$$;

-- 4.2 fn_hitung_ips: Menghitung IPS mahasiswa per semester (JOIN skala_ip untuk 3NF)
CREATE OR REPLACE FUNCTION fn_hitung_ips(p_nim VARCHAR, p_kode_semester VARCHAR)
RETURNS NUMERIC(4,2)
LANGUAGE plpgsql
AS $$
DECLARE
    v_ips NUMERIC(4,2);
BEGIN
    SELECT COALESCE(
        ROUND(
            SUM(si.bobot_mutu * mk.sks)::NUMERIC / NULLIF(SUM(mk.sks), 0),
            2
        ),
        0.00
    )
    INTO v_ips
    FROM peserta_kelas pk
    JOIN mata_kuliah mk ON mk.kode_mk = pk.kode_mk
    JOIN skala_ip si    ON si.huruf_mutu = pk.huruf_mutu
    WHERE pk.nim = p_nim
      AND pk.kode_semester = p_kode_semester
      AND pk.huruf_mutu IS NOT NULL;

    RETURN COALESCE(v_ips, 0.00);
END;
$$;

-- 4.3 fn_sisa_kuota_presensi: Maksimal 3 pengajuan aktif (Menunggu/Disetujui) per MK per semester
CREATE OR REPLACE FUNCTION fn_sisa_kuota_presensi(
    p_nim           VARCHAR,
    p_kode_mk       VARCHAR,
    p_kode_semester VARCHAR
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_max_kuota CONSTANT INTEGER := 3;
    v_terpakai  INTEGER;
BEGIN
    SELECT COUNT(*)::INTEGER
    INTO v_terpakai
    FROM pengajuan_presensi pp
    JOIN pertemuan p ON p.id_pertemuan = pp.id_pertemuan
    WHERE pp.nim = p_nim
      AND p.kode_mk = p_kode_mk
      AND p.kode_semester = p_kode_semester
      AND pp.status_pengajuan IN ('Menunggu', 'Disetujui');

    RETURN GREATEST(0, v_max_kuota - COALESCE(v_terpakai, 0));
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. STORED PROCEDURES (3)
-- -----------------------------------------------------------------------------

-- 5.1 sp_generate_reminder_tugas: Membuat notifikasi reminder H-1 secara idempoten
CREATE OR REPLACE PROCEDURE sp_generate_reminder_tugas()
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO notifikasi (
        nim,
        id_tugas,
        jenis_notifikasi,
        judul_notifikasi,
        isi_notifikasi
    )
    SELECT
        pk.nim,
        t.id_tugas,
        'reminder_h1',
        LEFT('Pengingat H-1: ' || t.judul_tugas, 100),
        'Tugas "' || t.judul_tugas || '" pada mata kuliah ' || mk.nama_mk
            || ' akan jatuh tempo pada ' || TO_CHAR(t.tenggat_waktu, 'YYYY-MM-DD HH24:MI')
            || '. Segera selesaikan sebelum batas waktu.'
    FROM tugas t
    JOIN semester s       ON s.kode_semester = t.kode_semester AND s.is_active = TRUE
    JOIN mata_kuliah mk   ON mk.kode_mk = t.kode_mk
    JOIN peserta_kelas pk ON pk.kode_mk = t.kode_mk AND pk.kode_semester = t.kode_semester
    WHERE t.is_deleted = FALSE
      AND t.tenggat_waktu > NOW()
      AND t.tenggat_waktu <= NOW() + INTERVAL '24 hours'
      AND NOT EXISTS (
          SELECT 1
          FROM pengumpulan_tugas pt
          WHERE pt.id_tugas = t.id_tugas
            AND pt.nim = pk.nim
            AND pt.status_pengerjaan = 'Selesai'
      )
    ON CONFLICT ON CONSTRAINT uq_notifikasi_dedup DO NOTHING;
END;
$$;

-- 5.2 sp_validasi_presensi: Validasi pengajuan lupa presensi oleh PJ mata kuliah + audit log
CREATE OR REPLACE PROCEDURE sp_validasi_presensi(
    p_id_pengajuan  INT,
    p_nim_pj        VARCHAR,
    p_status_baru   VARCHAR,
    p_alasan        TEXT DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_nim_mahasiswa   VARCHAR(10);
    v_status_lama     VARCHAR(15);
    v_kode_mk         VARCHAR(10);
    v_kode_semester   VARCHAR(8);
    v_peran_validator VARCHAR(10);
    v_jumlah_setuju   INT;
BEGIN
    IF p_status_baru NOT IN ('Disetujui', 'Ditolak') THEN
        RAISE EXCEPTION 'Status validasi tidak valid: %. Gunakan ''Disetujui'' atau ''Ditolak''.', p_status_baru;
    END IF;

    SELECT pp.nim, pp.status_pengajuan, p.kode_mk, p.kode_semester
    INTO v_nim_mahasiswa, v_status_lama, v_kode_mk, v_kode_semester
    FROM pengajuan_presensi pp
    JOIN pertemuan p ON p.id_pertemuan = pp.id_pertemuan
    WHERE pp.id_pengajuan = p_id_pengajuan
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pengajuan presensi dengan ID % tidak ditemukan.', p_id_pengajuan;
    END IF;

    IF v_status_lama <> 'Menunggu' THEN
        RAISE EXCEPTION 'Pengajuan presensi ID % sudah divalidasi dengan status ''%''.', p_id_pengajuan, v_status_lama;
    END IF;

    IF v_nim_mahasiswa = p_nim_pj THEN
        RAISE EXCEPTION 'Validator (NIM: %) tidak boleh memvalidasi pengajuan presensi miliknya sendiri.', p_nim_pj;
    END IF;

    SELECT pk.peran_kelas
    INTO v_peran_validator
    FROM peserta_kelas pk
    WHERE pk.nim = p_nim_pj
      AND pk.kode_mk = v_kode_mk
      AND pk.kode_semester = v_kode_semester;

    IF NOT FOUND OR v_peran_validator <> 'PJ' THEN
        RAISE EXCEPTION 'Mahasiswa NIM % bukan PJ kelas untuk mata kuliah % semester %.', p_nim_pj, v_kode_mk, v_kode_semester;
    END IF;

    IF p_status_baru = 'Ditolak' AND (p_alasan IS NULL OR TRIM(p_alasan) = '') THEN
        RAISE EXCEPTION 'Alasan penolakan wajib diisi saat menolak pengajuan presensi.';
    END IF;

    IF p_status_baru = 'Disetujui' THEN
        SELECT COUNT(*)::INT
        INTO v_jumlah_setuju
        FROM pengajuan_presensi pp
        JOIN pertemuan p ON p.id_pertemuan = pp.id_pertemuan
        WHERE pp.nim = v_nim_mahasiswa
          AND p.kode_mk = v_kode_mk
          AND p.kode_semester = v_kode_semester
          AND pp.status_pengajuan = 'Disetujui';

        IF v_jumlah_setuju >= 3 THEN
            RAISE EXCEPTION 'Tidak dapat menyetujui: kuota lupa presensi NIM % pada % semester % sudah penuh (3/3).',
                v_nim_mahasiswa, v_kode_mk, v_kode_semester;
        END IF;
    END IF;

    UPDATE pengajuan_presensi
    SET status_pengajuan = p_status_baru,
        nim_validator    = p_nim_pj,
        alasan_penolakan = CASE WHEN p_status_baru = 'Ditolak' THEN TRIM(p_alasan) ELSE NULL END,
        waktu_validasi   = NOW()
    WHERE id_pengajuan = p_id_pengajuan;

    INSERT INTO log_validasi_presensi (
        id_pengajuan,
        nim_validator,
        status_lama,
        status_baru,
        waktu_aksi,
        catatan_validasi
    ) VALUES (
        p_id_pengajuan,
        p_nim_pj,
        v_status_lama,
        p_status_baru,
        NOW(),
        COALESCE(NULLIF(TRIM(p_alasan), ''), CASE WHEN p_status_baru = 'Disetujui' THEN 'Disetujui oleh PJ kelas' ELSE NULL END)
    );
END;
$$;

-- 5.3 sp_tetapkan_jawaban_terbaik: Menetapkan satu jawaban terbaik oleh pemilik pertanyaan
CREATE OR REPLACE PROCEDURE sp_tetapkan_jawaban_terbaik(
    p_id_pertanyaan  INT,
    p_id_jawaban     INT,
    p_nim_penanya    VARCHAR
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_pemilik_pertanyaan VARCHAR(10);
    v_pemilik_jawaban    VARCHAR(10);
BEGIN
    SELECT nim
    INTO v_pemilik_pertanyaan
    FROM konten_forum
    WHERE id_konten = p_id_pertanyaan
      AND tipe_konten = 'Pertanyaan'
      AND is_deleted = FALSE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pertanyaan dengan ID % tidak ditemukan atau sudah dihapus.', p_id_pertanyaan;
    END IF;

    IF v_pemilik_pertanyaan <> p_nim_penanya THEN
        RAISE EXCEPTION 'Hanya pemilik pertanyaan (NIM: %) yang berhak menetapkan jawaban terbaik.', v_pemilik_pertanyaan;
    END IF;

    SELECT nim
    INTO v_pemilik_jawaban
    FROM konten_forum
    WHERE id_konten = p_id_jawaban
      AND id_konten_induk = p_id_pertanyaan
      AND tipe_konten = 'Jawaban'
      AND is_deleted = FALSE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Jawaban dengan ID % tidak valid untuk pertanyaan ID %.', p_id_jawaban, p_id_pertanyaan;
    END IF;

    IF v_pemilik_jawaban = p_nim_penanya THEN
        RAISE EXCEPTION 'Pemilik pertanyaan tidak diperbolehkan memilih jawabannya sendiri sebagai jawaban terbaik.';
    END IF;

    -- Cabut status is_helpful dari jawaban terbaik sebelumnya (bila ada)
    UPDATE konten_forum
    SET is_helpful   = FALSE,
        waktu_diubah = NOW()
    WHERE id_konten_induk = p_id_pertanyaan
      AND tipe_konten = 'Jawaban'
      AND is_helpful = TRUE
      AND id_konten <> p_id_jawaban;

    -- Tetapkan jawaban terbaik baru (trigger otomatis menyinkronkan reputasi_mahasiswa)
    UPDATE konten_forum
    SET is_helpful   = TRUE,
        waktu_diubah = NOW()
    WHERE id_konten = p_id_jawaban;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. TRIGGER FUNCTIONS (5) & TRIGGERS (6)
-- -----------------------------------------------------------------------------

-- 6.1 trg_konversi_nilai_peserta: Otomatis mengisi huruf_mutu dari nilai_angka
CREATE OR REPLACE FUNCTION fn_trg_konversi_nilai_peserta()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.nilai_angka IS NULL THEN
        NEW.huruf_mutu := NULL;
    ELSE
        SELECT fm.huruf_mutu
        INTO NEW.huruf_mutu
        FROM fn_konversi_mutu(NEW.nilai_angka) fm;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_konversi_nilai_peserta
    BEFORE INSERT OR UPDATE OF nilai_angka
    ON peserta_kelas
    FOR EACH ROW
    EXECUTE FUNCTION fn_trg_konversi_nilai_peserta();

-- 6.2 trg_status_pengumpulan_tugas: Hitung ketepatan, durasi terlambat, & auto-lock
CREATE OR REPLACE FUNCTION fn_trg_status_pengumpulan_tugas()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_kode_mk        VARCHAR(10);
    v_kode_semester  VARCHAR(8);
    v_tenggat        TIMESTAMP;
    v_toleransi      SMALLINT;
    v_deleted        BOOLEAN;
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.is_locked = TRUE THEN
        RAISE EXCEPTION 'Pengumpulan tugas (ID: %) sudah terkunci karena melewati batas toleransi keterlambatan dan tidak dapat diubah lagi.', OLD.id_pengumpulan;
    END IF;

    SELECT t.kode_mk, t.kode_semester, t.tenggat_waktu, t.batas_toleransi_hari, t.is_deleted
    INTO v_kode_mk, v_kode_semester, v_tenggat, v_toleransi, v_deleted
    FROM tugas t
    WHERE t.id_tugas = NEW.id_tugas;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Tugas dengan ID % tidak ditemukan.', NEW.id_tugas;
    END IF;

    IF v_deleted = TRUE THEN
        RAISE EXCEPTION 'Tugas dengan ID % sudah dihapus dan tidak menerima pengumpulan baru.', NEW.id_tugas;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM peserta_kelas pk
        WHERE pk.nim = NEW.nim
          AND pk.kode_mk = v_kode_mk
          AND pk.kode_semester = v_kode_semester
    ) THEN
        RAISE EXCEPTION 'Mahasiswa NIM % tidak terdaftar pada mata kuliah % semester %.',
            NEW.nim, v_kode_mk, v_kode_semester;
    END IF;

    IF NEW.status_pengerjaan = 'Selesai' THEN
        IF NEW.waktu_selesai IS NULL THEN
            NEW.waktu_selesai := NOW();
        END IF;

        IF NEW.waktu_selesai <= v_tenggat THEN
            NEW.status_ketepatan       := 'Tepat Waktu';
            NEW.durasi_terlambat_menit := 0;
            NEW.is_locked              := FALSE;
        ELSE
            NEW.status_ketepatan       := 'Terlambat';
            NEW.durasi_terlambat_menit := GREATEST(1, FLOOR(EXTRACT(EPOCH FROM (NEW.waktu_selesai - v_tenggat)) / 60)::INT);

            IF NEW.waktu_selesai > v_tenggat + make_interval(days => v_toleransi) THEN
                NEW.is_locked := TRUE;
            ELSE
                NEW.is_locked := FALSE;
            END IF;
        END IF;
    ELSE
        NEW.waktu_selesai          := NULL;
        NEW.status_ketepatan       := NULL;
        NEW.durasi_terlambat_menit := 0;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_status_pengumpulan_tugas
    BEFORE INSERT OR UPDATE
    ON pengumpulan_tugas
    FOR EACH ROW
    EXECUTE FUNCTION fn_trg_status_pengumpulan_tugas();

-- 6.3 trg_cegah_self_vote: Cegah upvote terhadap konten milik sendiri
CREATE OR REPLACE FUNCTION fn_trg_cegah_self_vote()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_pemilik VARCHAR(10);
    v_deleted BOOLEAN;
BEGIN
    SELECT kf.nim, kf.is_deleted
    INTO v_pemilik, v_deleted
    FROM konten_forum kf
    WHERE kf.id_konten = NEW.id_konten;

    IF NOT FOUND OR v_deleted = TRUE THEN
        RAISE EXCEPTION 'Konten forum dengan ID % tidak ditemukan atau sudah dihapus.', NEW.id_konten;
    END IF;

    IF v_pemilik = NEW.nim THEN
        RAISE EXCEPTION 'Mahasiswa dilarang memberikan upvote pada konten milik sendiri';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_cegah_self_vote
    BEFORE INSERT
    ON upvote_forum
    FOR EACH ROW
    EXECUTE FUNCTION fn_trg_cegah_self_vote();

-- 6.4 fn_trg_update_reputasi_dan_gelar: Recalculate & UPSERT reputasi_mahasiswa
CREATE OR REPLACE FUNCTION fn_trg_update_reputasi_dan_gelar()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_target_nims VARCHAR(10)[] := ARRAY[]::VARCHAR(10)[];
    v_nim         VARCHAR(10);
    v_author_nim  VARCHAR(10);
    v_kontribusi  INT;
    v_helpful     INT;
    v_upvote      INT;
    v_p_aktif     INT;
    v_p_percaya   INT;
    v_p_viral     INT;
BEGIN
    IF TG_TABLE_NAME = 'konten_forum' THEN
        IF TG_OP IN ('INSERT', 'UPDATE') THEN
            v_target_nims := array_append(v_target_nims, NEW.nim);
        END IF;
        IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND OLD.nim <> NEW.nim) THEN
            v_target_nims := array_append(v_target_nims, OLD.nim);
        END IF;
    ELSIF TG_TABLE_NAME = 'upvote_forum' THEN
        SELECT kf.nim
        INTO v_author_nim
        FROM konten_forum kf
        WHERE kf.id_konten = COALESCE(NEW.id_konten, OLD.id_konten);

        IF FOUND THEN
            v_target_nims := array_append(v_target_nims, v_author_nim);
        END IF;
    END IF;

    FOREACH v_nim IN ARRAY v_target_nims
    LOOP
        SELECT
            COUNT(*)::INT,
            COALESCE(SUM(
                CASE kf.tipe_konten
                    WHEN 'Pertanyaan' THEN 2
                    WHEN 'Jawaban'    THEN 5
                    WHEN 'Komentar'   THEN 1
                    ELSE 0
                END
            ), 0)::INT
        INTO v_kontribusi, v_p_aktif
        FROM konten_forum kf
        WHERE kf.nim = v_nim
          AND kf.is_deleted = FALSE;

        SELECT COUNT(*)::INT
        INTO v_helpful
        FROM konten_forum kf
        WHERE kf.nim = v_nim
          AND kf.is_deleted = FALSE
          AND kf.tipe_konten = 'Jawaban'
          AND kf.is_helpful = TRUE;

        SELECT COUNT(*)::INT
        INTO v_upvote
        FROM upvote_forum uf
        JOIN konten_forum kf ON kf.id_konten = uf.id_konten
        WHERE kf.nim = v_nim
          AND kf.is_deleted = FALSE;

        v_p_percaya := v_helpful * 10;
        v_p_viral   := v_upvote * 3;

        INSERT INTO reputasi_mahasiswa (
            nim,
            total_kontribusi,
            poin_keaktifan,
            total_helpful,
            poin_kepercayaan,
            total_upvote,
            poin_viralitas,
            waktu_diubah,
            gelar_keaktifan,
            gelar_kepercayaan,
            gelar_viralitas
        ) VALUES (
            v_nim,
            v_kontribusi,
            v_p_aktif,
            v_helpful,
            v_p_percaya,
            v_upvote,
            v_p_viral,
            NOW(),
            CASE WHEN v_kontribusi >= 50 OR v_p_aktif   >= 100 THEN 'Aktif'      ELSE NULL END,
            CASE WHEN v_helpful    >= 30 OR v_p_percaya >= 300 THEN 'Terpercaya' ELSE NULL END,
            CASE WHEN v_upvote     >= 30 OR v_p_viral   >= 90  THEN 'Populer'    ELSE NULL END
        )
        ON CONFLICT (nim) DO UPDATE SET
            total_kontribusi  = EXCLUDED.total_kontribusi,
            poin_keaktifan    = EXCLUDED.poin_keaktifan,
            total_helpful     = EXCLUDED.total_helpful,
            poin_kepercayaan  = EXCLUDED.poin_kepercayaan,
            total_upvote      = EXCLUDED.total_upvote,
            poin_viralitas    = EXCLUDED.poin_viralitas,
            waktu_diubah      = NOW(),
            gelar_keaktifan   = EXCLUDED.gelar_keaktifan,
            gelar_kepercayaan = EXCLUDED.gelar_kepercayaan,
            gelar_viralitas   = EXCLUDED.gelar_viralitas;
    END LOOP;

    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_update_reputasi_konten
    AFTER INSERT OR UPDATE OR DELETE
    ON konten_forum
    FOR EACH ROW
    EXECUTE FUNCTION fn_trg_update_reputasi_dan_gelar();

CREATE TRIGGER trg_update_reputasi_upvote
    AFTER INSERT OR DELETE
    ON upvote_forum
    FOR EACH ROW
    EXECUTE FUNCTION fn_trg_update_reputasi_dan_gelar();

-- 6.5 trg_validasi_lupa_presensi: Cek keanggotaan kelas, hari yang sama, & sisa kuota
CREATE OR REPLACE FUNCTION fn_trg_validasi_lupa_presensi()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_kode_mk        VARCHAR(10);
    v_kode_semester  VARCHAR(8);
    v_tgl_pertemuan  DATE;
    v_sisa_kuota     INTEGER;
BEGIN
    SELECT p.kode_mk, p.kode_semester, p.tanggal_pertemuan
    INTO v_kode_mk, v_kode_semester, v_tgl_pertemuan
    FROM pertemuan p
    WHERE p.id_pertemuan = NEW.id_pertemuan;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pertemuan dengan ID % tidak ditemukan.', NEW.id_pertemuan;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM peserta_kelas pk
        WHERE pk.nim = NEW.nim
          AND pk.kode_mk = v_kode_mk
          AND pk.kode_semester = v_kode_semester
    ) THEN
        RAISE EXCEPTION 'Mahasiswa NIM % tidak terdaftar sebagai peserta mata kuliah % semester %.',
            NEW.nim, v_kode_mk, v_kode_semester;
    END IF;

    IF NEW.waktu_pengajuan::DATE <> v_tgl_pertemuan THEN
        RAISE EXCEPTION 'Pengajuan lupa presensi wajib dilakukan pada tanggal pertemuan yang sama (%), bukan %.',
            v_tgl_pertemuan, NEW.waktu_pengajuan::DATE;
    END IF;

    v_sisa_kuota := fn_sisa_kuota_presensi(NEW.nim, v_kode_mk, v_kode_semester);
    IF v_sisa_kuota <= 0 THEN
        RAISE EXCEPTION 'Kuota pengajuan lupa presensi NIM % pada mata kuliah % semester % telah habis (maksimal 3 kali).',
            NEW.nim, v_kode_mk, v_kode_semester;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validasi_lupa_presensi
    BEFORE INSERT
    ON pengajuan_presensi
    FOR EACH ROW
    EXECUTE FUNCTION fn_trg_validasi_lupa_presensi();

-- -----------------------------------------------------------------------------
-- 7. VIEWS (4)
-- -----------------------------------------------------------------------------

-- 7.1 vw_dashboard_tugas_mahasiswa
CREATE OR REPLACE VIEW vw_dashboard_tugas_mahasiswa AS
SELECT
    t.id_tugas,
    t.kode_mk,
    mk.nama_mk,
    t.kode_semester,
    t.judul_tugas,
    t.deskripsi_tugas,
    t.tanggal_diberikan,
    t.tenggat_waktu,
    t.batas_toleransi_hari,
    pk.nim,
    m.nama_lengkap,
    pt.id_pengumpulan,
    COALESCE(pt.status_pengerjaan, 'Belum Dikerjakan')    AS status_pengerjaan,
    pt.waktu_selesai,
    pt.status_ketepatan,
    COALESCE(pt.durasi_terlambat_menit, 0)                AS durasi_terlambat_menit,
    COALESCE(pt.is_locked, FALSE)                         AS is_locked,
    (t.tenggat_waktu - NOW())                             AS sisa_waktu,
    (t.tenggat_waktu - NOW())::TEXT                       AS sisa_waktu_text,
    EXTRACT(EPOCH FROM (t.tenggat_waktu - NOW()))::BIGINT AS sisa_detik
FROM peserta_kelas pk
JOIN semester s        ON s.kode_semester = pk.kode_semester AND s.is_active = TRUE
JOIN mahasiswa m       ON m.nim = pk.nim
JOIN mata_kuliah mk    ON mk.kode_mk = pk.kode_mk
JOIN tugas t           ON t.kode_mk = pk.kode_mk
                      AND t.kode_semester = pk.kode_semester
                      AND t.is_deleted = FALSE
LEFT JOIN pengumpulan_tugas pt
                       ON pt.id_tugas = t.id_tugas
                      AND pt.nim = pk.nim;

-- 7.2 vw_rekap_presensi_per_mk
CREATE OR REPLACE VIEW vw_rekap_presensi_per_mk AS
SELECT
    p.id_pertemuan,
    p.kode_semester,
    p.kode_mk,
    mk.nama_mk,
    p.pertemuan_ke,
    p.tanggal_pertemuan,
    p.topik,
    COUNT(pp.id_pengajuan)::INT                                                  AS total_pengajuan,
    COUNT(pp.id_pengajuan) FILTER (WHERE pp.status_pengajuan = 'Menunggu')::INT  AS jumlah_menunggu,
    COUNT(pp.id_pengajuan) FILTER (WHERE pp.status_pengajuan = 'Disetujui')::INT AS jumlah_disetujui,
    COUNT(pp.id_pengajuan) FILTER (WHERE pp.status_pengajuan = 'Ditolak')::INT   AS jumlah_ditolak
FROM pertemuan p
JOIN mata_kuliah mk ON mk.kode_mk = p.kode_mk
LEFT JOIN pengajuan_presensi pp ON pp.id_pertemuan = p.id_pertemuan
GROUP BY p.id_pertemuan, p.kode_semester, p.kode_mk, mk.nama_mk,
         p.pertemuan_ke, p.tanggal_pertemuan, p.topik;

-- 7.3 vw_transkrip_ips_semester (uses semester_ke)
CREATE OR REPLACE VIEW vw_transkrip_ips_semester AS
SELECT
    pk.nim,
    m.nama_lengkap,
    m.angkatan,
    m.kelas,
    pk.kode_semester,
    s.tahun_ajaran,
    s.semester_ke,
    s.is_active,
    COUNT(pk.kode_mk)::INT                                                 AS total_mk,
    COALESCE(SUM(mk.sks), 0)::INT                                          AS total_sks,
    COALESCE(SUM(mk.sks) FILTER (WHERE pk.huruf_mutu IS NOT NULL), 0)::INT AS sks_dinilai,
    fn_hitung_ips(pk.nim, pk.kode_semester)                                AS ips,
    CASE
        WHEN fn_hitung_ips(pk.nim, pk.kode_semester) >= 3.50 THEN 'Sangat Memuaskan'
        WHEN fn_hitung_ips(pk.nim, pk.kode_semester) >= 3.00 THEN 'Memuaskan'
        WHEN fn_hitung_ips(pk.nim, pk.kode_semester) >= 2.00 THEN 'Cukup'
        ELSE 'Peringatan Akademik'
    END                                                                    AS status_prestasi
FROM peserta_kelas pk
JOIN mahasiswa m    ON m.nim = pk.nim
JOIN semester s     ON s.kode_semester = pk.kode_semester
JOIN mata_kuliah mk ON mk.kode_mk = pk.kode_mk
GROUP BY pk.nim, m.nama_lengkap, m.angkatan, m.kelas,
         pk.kode_semester, s.tahun_ajaran, s.semester_ke, s.is_active;

-- 7.4 vw_papan_peringkat_mahasiswa
CREATE OR REPLACE VIEW vw_papan_peringkat_mahasiswa AS
SELECT
    m.nim,
    m.nama_lengkap,
    m.kelas,
    COALESCE(r.poin_keaktifan, 0)                                     AS poin_keaktifan,
    RANK() OVER (ORDER BY COALESCE(r.poin_keaktifan, 0) DESC)::INT    AS peringkat_keaktifan,
    r.gelar_keaktifan,
    COALESCE(r.poin_kepercayaan, 0)                                   AS poin_kepercayaan,
    RANK() OVER (ORDER BY COALESCE(r.poin_kepercayaan, 0) DESC)::INT  AS peringkat_kepercayaan,
    r.gelar_kepercayaan,
    COALESCE(r.poin_viralitas, 0)                                     AS poin_viralitas,
    RANK() OVER (ORDER BY COALESCE(r.poin_viralitas, 0) DESC)::INT    AS peringkat_viralitas,
    r.gelar_viralitas
FROM mahasiswa m
LEFT JOIN reputasi_mahasiswa r ON r.nim = m.nim;

-- -----------------------------------------------------------------------------
-- 8. SEED DATA
-- -----------------------------------------------------------------------------

-- 8.1 Mahasiswa (4 real group members, angkatan 2025, kelas 2C)
INSERT INTO mahasiswa (nim, nama_lengkap, email, angkatan, kelas) VALUES
    ('251524074', 'Lunaraya Zenithra Al Aulia Hudaya', 'lunaraya.hudaya@polban.ac.id',  2025, '2C'),
    ('251524080', 'Najla Gianneta Agisny',             'najla.agisny@polban.ac.id',     2025, '2C'),
    ('251524081', 'Nesya Fadillah Kinantiasa',         'nesya.kinantiasa@polban.ac.id', 2025, '2C'),
    ('251524088', 'Sulthan Faazaa Akbar Riyandoro',    'sulthan.riyandoro@polban.ac.id',2025, '2C');

-- 8.2 Semester (2 semesters: 20252 inactive, 20261 active)
INSERT INTO semester (kode_semester, tahun_ajaran, semester_ke, tanggal_mulai, tanggal_selesai, is_active) VALUES
    ('20252', '2025/2026', 2, '2026-02-02', '2026-06-30', FALSE),
    ('20261', '2026/2027', 3, '2026-08-24', '2027-01-15', TRUE);

-- 8.3 Mata Kuliah (3 courses)
INSERT INTO mata_kuliah (kode_mk, nama_mk, sks, jenis_mk) VALUES
    ('25TI2104', 'Sistem Basis Data',  3, 'Praktek'),
    ('25TI2105', 'Jaringan Komputer',  3, 'Praktek'),
    ('25TI2106', 'Aljabar Linear',     2, 'Teori');

-- 8.4 Skala IP (7 rows)
INSERT INTO skala_ip (huruf_mutu, nilai_min, nilai_max, bobot_mutu) VALUES
    ('A',  80.00, 100.00, 4.00),
    ('AB', 75.00,  79.99, 3.50),
    ('B',  70.00,  74.99, 3.00),
    ('BC', 65.00,  69.99, 2.50),
    ('C',  55.00,  64.99, 2.00),
    ('D',  40.00,  54.99, 1.00),
    ('E',   0.00,  39.99, 0.00);

-- 8.5 Peserta Kelas (7 rows; huruf_mutu auto-derived by trg_konversi_nilai_peserta)
INSERT INTO peserta_kelas (nim, kode_mk, kode_semester, peran_kelas, nilai_angka) VALUES
    ('251524074', '25TI2104', '20261', 'PJ',      86.50), -- Lunaraya SBD -> A  (4.00)
    ('251524074', '25TI2105', '20261', 'Reguler', 78.00), -- Lunaraya JK  -> AB (3.50)
    ('251524074', '25TI2106', '20261', 'Reguler', 82.00), -- Lunaraya AL  -> A  (4.00) -> IPS 3.81
    ('251524080', '25TI2104', '20261', 'Reguler', 74.00), -- Najla    SBD -> B  (3.00)
    ('251524080', '25TI2105', '20261', 'PJ',      81.00), -- Najla    JK  -> A  (4.00) -> IPS 3.50
    ('251524081', '25TI2104', '20261', 'Reguler', 67.50), -- Nesya    SBD -> BC (2.50) -> IPS 2.50
    ('251524088', '25TI2104', '20261', 'Reguler', 90.00); -- Sulthan  SBD -> A  (4.00) -> IPS 4.00

-- 8.6 Tugas (3 tasks in 25TI2104 / 20261)
INSERT INTO tugas (kode_mk, kode_semester, judul_tugas, deskripsi_tugas, tanggal_diberikan, tenggat_waktu, batas_toleransi_hari) VALUES
    (
        '25TI2104',
        '20261',
        'Tugas 1: Normalisasi & ERD Akademik',
        'Rancang ERD dan normalisasi hingga 3NF untuk studi kasus sistem akademik tingkat kelas.',
        NOW() - INTERVAL '2 days',
        NOW() + INTERVAL '12 hours',
        7
    ),
    (
        '25TI2104',
        '20261',
        'Tugas 2: Implementasi DDL & Constraint PostgreSQL',
        'Implementasikan seluruh tabel, constraint, index, dan sequence pada PostgreSQL.',
        '2026-11-01 08:00:00',
        '2026-11-10 23:59:00',
        7
    ),
    (
        '25TI2105',
        '20261',
        'Tugas 3: Konfigurasi Routing & Subnetting Jarkom',
        'Lakukan simulasi routing statis dan subnetting pada topologi jaringan kampus.',
        NOW() - INTERVAL '1 day',
        NOW() + INTERVAL '5 days',
        7
    );

-- 8.7 Pengumpulan Tugas (4 rows; status_ketepatan, durasi_terlambat_menit, is_locked auto-set by trigger)
INSERT INTO pengumpulan_tugas (id_tugas, nim, status_pengerjaan, waktu_selesai) VALUES
    (1, '251524074', 'Selesai',           NOW()),                  -- Lunaraya: on-time on Task 1
    (1, '251524080', 'Sedang Dikerjakan', NULL),                   -- Najla: in progress on Task 1
    (2, '251524081', 'Selesai',           '2026-11-11 01:29:00'),  -- Nesya: 90-min late on Task 2
    (2, '251524088', 'Selesai',           '2026-11-18 23:59:00');  -- Sulthan: 8-days late auto-locked on Task 2

-- 8.8 Konten Forum (4 rows)
INSERT INTO konten_forum (kode_mk, id_konten_induk, nim, tipe_konten, judul_diskusi, isi_konten) VALUES
    (
        '25TI2104',
        NULL,
        '251524074',
        'Pertanyaan',
        'Perbedaan 3NF dan BCNF pada Tabel Peserta Kelas',
        'Mengapa kolom bobot_mutu tidak boleh disimpan di tabel peserta_kelas jika huruf_mutu sudah ada? Apakah ini pelanggaran 3NF atau BCNF?'
    ),
    (
        '25TI2104',
        1,
        '251524080',
        'Jawaban',
        NULL,
        'Menyimpan bobot_mutu di peserta_kelas menimbulkan ketergantungan transitif (id_peserta -> huruf_mutu -> bobot_mutu), sehingga melanggar 3NF. Solusinya referensi lewat FK huruf_mutu ke tabel skala_ip.'
    ),
    (
        '25TI2104',
        1,
        '251524081',
        'Jawaban',
        NULL,
        'Betul, selain itu jika bobot skala nilai berubah di masa depan, update cukup dilakukan satu kali di skala_ip tanpa anomali pembaruan.'
    ),
    (
        '25TI2104',
        3,
        '251524088',
        'Komentar',
        NULL,
        'Terima kasih penjelasannya! Jadi IPS dihitung dinamis dengan JOIN skala_ip melalui fungsi fn_hitung_ips.'
    );

-- 8.9 Upvote Forum (3 rows; triggers update reputasi_mahasiswa)
INSERT INTO upvote_forum (id_konten, nim) VALUES
    (2, '251524074'), -- Lunaraya upvotes Najla's answer
    (3, '251524074'), -- Lunaraya upvotes Nesya's answer
    (3, '251524088'); -- Sulthan upvotes Nesya's answer

-- 8.10 Tetapkan Jawaban Terbaik via Stored Procedure (Lunaraya chooses Najla's answer)
CALL sp_tetapkan_jawaban_terbaik(1, 2, '251524074');

-- 8.11 Pertemuan (4 meetings + 1 extra meeting ke-13 dated CURRENT_DATE for live demo)
INSERT INTO pertemuan (kode_mk, kode_semester, pertemuan_ke, tanggal_pertemuan, topik) VALUES
    ('25TI2104', '20261',  9, '2026-11-12', 'Normalisasi 1NF-3NF'),
    ('25TI2104', '20261', 10, '2026-11-19', 'Indeks dan Optimasi Query'),
    ('25TI2104', '20261', 11, '2026-11-26', 'Stored Procedure & Function PL/pgSQL'),
    ('25TI2104', '20261', 12, '2026-12-03', 'Trigger dan Audit Trail'),
    ('25TI2104', '20261', 13, CURRENT_DATE, 'Review & Live Demo Basis Data');

-- 8.12 Pengajuan Presensi (4 rows; same-day timestamps satisfy trg_validasi_lupa_presensi)
INSERT INTO pengajuan_presensi (id_pertemuan, nim, waktu_pengajuan, alasan_pengajuan) VALUES
    (1, '251524080', '2026-11-12 10:15:00', 'Terlambat klik presensi karena jaringan lab terputus'),
    (2, '251524080', '2026-11-19 09:40:00', 'Fokus menyelesaikan praktik hingga sesi presensi tertutup'),
    (3, '251524080', '2026-11-26 11:05:00', 'Perangkat sempat restart saat pengisian presensi'),
    (4, '251524081', '2026-12-03 13:20:00', 'Lupa mengisi presensi setelah kelas berakhir');

-- 8.13 Validasi Presensi via Stored Procedure (Lunaraya as PJ of 25TI2104)
CALL sp_validasi_presensi(1, '251524074', 'Disetujui', 'Terverifikasi hadir di lab pada pertemuan ke-9');
CALL sp_validasi_presensi(2, '251524074', 'Disetujui', 'Terverifikasi hadir di lab pada pertemuan ke-10');
CALL sp_validasi_presensi(3, '251524074', 'Disetujui', 'Terverifikasi hadir di lab pada pertemuan ke-11');
CALL sp_validasi_presensi(4, '251524074', 'Ditolak',   'Bukti kehadiran pada sesi praktikum ke-12 tidak ditemukan');

-- 8.14 Generate Reminder H-1 TWICE to verify deduplication (uq_notifikasi_dedup)
CALL sp_generate_reminder_tugas();
CALL sp_generate_reminder_tugas();
