# SECURITY_NOTES.md

## Ringkasan
Perbaikan keamanan dilakukan berurutan per fase (1 commit per fase). Tidak ada secret yang ditulis ke repo ini. `.env` dihapus dari tracking git (`git rm --cached .env`) tetapi file lokal tidak dihapus.

## Keputusan untuk poin [TANYA]
1. **RFID `/api/attendances/store` dipanggil perangkat fisik langsung?** Jawaban user: **Tidak**.
   - Keputusan: jalur `x-device-key` **tidak** diaktifkan. Endpoint `POST /api/attendances/store` sekarang hanya `teacher/admin` (JWT). Jika nanti perangkat RFID perlu akses langsung, tambahkan middleware device-key fail-closed (`x-device-key` + `crypto.timingSafeEqual` + `DEVICE_API_KEY`) dan mount sebagai `requireAdminOrDevice`.
2. **Login siswa?** Jawaban user: **Ya, difungsikan kembali** untuk akses alur user (termasuk halaman cetak/input/data siswa/guru sesuai kebutuhan produk).
   - Keputusan: server menerbitkan cookie+JWT untuk role valid (termasuk `student`) setelah kredensial benar. **Otorisasi endpoint tetap ketat** sesuai matriks (rute admin/data tetap teacher/admin; endpoint NIS memakai owner-or-admin). Frontend sign-in tidak lagi memblokir siswa.
3. **Password siswa hasil import register-bulk?** Jawaban user: password existing jangan diubah; setelah update pakai bcrypt.
   - Keputusan: `register-bulk` mengabaikan `password` dari klien, me-whitelist field, memaksa role enum (`student`/`teacher`), dan menyimpan hash bcrypt dari random 32-byte (akun tidak bisa login sampai password di-set/reset). Password existing di DB tidak disentuh.
4. **Tap mode `keluar` tanpa check-in?** Jawaban user: **jangan ubah flow tap keluar** yang sudah berjalan; hanya tutup celah keamanan.
   - Keputusan: flow tap dipertahankan (termasuk perilaku keluar tanpa check-in yang saat ini membuat record). Yang diperketat: validasi input (status enum, note max 200, idcard format, MAC format), escape `ilike`, dan deteksi nama ambigu (409). Tidak ada perubahan aturan bisnis flow keluar/masuk.
5. **Upstash/Vercel KV untuk rate limit?** Jawaban user: **Belum**.
   - Keputusan: rate limit login/register tetap aktif dengan store in-memory default + interface limiter Express yang bisa diganti. Untuk produksi multi-instance/serverless, wajib pindah ke store bersama (Upstash Redis / Vercel KV) agar limit efektif.

## Perubahan per fase

### Fase 1 - Pulihkan autentikasi & otorisasi
- `backend/app.js`: hapus middleware auth no-op; pasang middleware asli; satukan mount route `/api` dan `/api/v1` ke router data; lindungi `/api-docs` dan `/openapi.yaml` (non-production + teacher/admin); pertahankan cron endpoint.
- `backend/routes/dataRoutes.js` (baru): router data tunggal untuk attendances/users dengan guard sesuai matriks.
- `backend/routes/authRoutes.js`: hapus no-op; login/register publik rate-limited; logout clear cookie; `register-bulk` teacher/admin.
- `backend/routes/adminRoutes.js`: pakai middleware asli.
- `backend/routes/apiV1.js`: dihapus (duplikat).
- `backend/middlewares/ownerOrAdmin.js` (baru): izinkan teacher/admin atau pemilik NIS.
- `backend/controllers/authController.js`: JWT dikurangi ke `id,role,nis,email`; TTL 8 jam; cookie 8 jam; password check tetap bcrypt; pesan login seragam.
- `backend/middlewares/authMiddleware.js`, `backend/middlewares/adminMiddleware.js`: dipakai kembali (tanpa ubah logika inti).
- `frontEnd/page/content/signIn.js`: izinkan login siswa (UI) tanpa melemahkan guard server-side.

### Fase 2 - Hentikan kebocoran data
- `backend/controllers/userController.js`: select kolom aman eksplisit (tanpa `password`), pagination opsional.
- `backend/controllers/attendanceController.js`: hapus idcard dari pesan sukses/gagal; hapus echo input mentah user; Map lookup by idcard; pagination/filter tanggal untuk attendances; error DB tidak dibocorkan ke klien.
- `backend/controllers/authController.js`: register-bulk tidak mengembalikan detail DB error.

### Fase 3 - Validasi input & mass assignment
- `backend/validators/index.js` (baru): schema/validator (zod), escapeLike, validasi MAC/idcard/status.
- `backend/controllers/authController.js`: validasi register; register-bulk whitelist+strip field asing, max 500, role enum, random bcrypt password.
- `backend/controllers/attendanceController.js`: validasi status/note/mac/idcard/time_finish/id; escapeLike + 409 untuk nama ambigu.
- `backend/controllers/userController.js`: validasi NIS/role/ID.
- `package.json`, `package-lock.json`: tambah dependency `zod`.

### Fase 4 - Cron & auto-checkout
- `backend/controllers/attendanceController.js`: cron endpoint fail-closed bila `CRON_SECRET` kosong; hanya `Authorization: Bearer <CRON_SECRET>`; `crypto.timingSafeEqual`.
- `backend/app.js`: hapus `setInterval`/startup auto-checkout; jadwal pakai Vercel Cron.

### Fase 5 - Supabase & secret handling
- `backend/config/db.js`: pakai `SUPABASE_SERVICE_ROLE_KEY`, tanpa fallback placeholder; fail fast bila env kosong.
- `backend/migrations/manual/003_enable_rls.sql` (baru): SQL manual RLS + revoke anon/authenticated.
- `.gitignore`: ignore `.env` dan `.env.*` (kecuali `.env.example`).
- `.env.example` (baru): nama variabel saja.
- `.env`: dihapus dari git tracking (`git rm --cached`), file lokal tetap ada.
- `backend/app.js`: fail fast bila `JWT_SECRET` kosong/<32 char.

### Fase 6 - Rate limit, sesi, header
- `backend/app.js`: `trust proxy`, CSRF guard untuk non-GET API (wajib `X-Requested-With: fetch` atau Origin same-origin/allowlist).
- `backend/routes/authRoutes.js`: login limiter 5/15 menit per IP+email (lowercase), register limiter terpisah, logout clear cookie dengan opsi sama.
- `backend/controllers/authController.js`: token tidak lagi dikembalikan di body login; cookie HttpOnly + SameSite=Lax + Secure(prod) + path=/.
- Frontend wrappers (`dashboard.html`, `statistika.html`, `traffic.html`, `index.html`): kirim `X-Requested-With: fetch`, batasi URL ke same-origin/API_BASE.
- `frontEnd/page/content/signIn.js`: tidak menyimpan token di sessionStorage.
- `vercel.json`: security headers + CSP baseline.

### Fase 7 - Frontend XSS hardening
- `frontEnd/components/escape.js`: `escapeHtml` + `csvSafe`.
- Escaping ditambahkan pada view kritis: `traffic.js`, `detailSiswa.js`, `inputStudent.js` (tabel), `statistika.js` (nama/rombel/note).
- CSV traffic memakai `csvSafe`.
- SweetAlert2 dipin versi; xlsx dipindah ke CDN resmi SheetJS `0.20.3` dan CSP diupdate.

### Fase 8 - Bersih-bersih
- Hapus `backend/app.js.backup`, `test_server.js`, dan route duplikat `backend/routes/apiV1.js`.
- `package.json` test script diganti ke syntax check backend inti.

### Fase 9 - Verifikasi
- `scripts/security-smoke-test.mjs`: smoke test read-only (auth gate, owner check, cron fail-closed).

## Utang teknis tersisa
- CSP masih memakai `'unsafe-inline'` (ada inline script/onclick di frontend) dan perlu migrasi nonce/hash.
- Rate limit login/register masih in-memory (tidak shared antar instance serverless).
- Riwayat git masih mengandung jejak `.env` lama; perlu pembersihan histori oleh pemilik repo (lihat langkah manual).
- `backend/app.js.backup` / `test_server.js` (jika belum dihapus pada fase 8) perlu dibersihkan.
- Frontend masih menyimpan token di sessionStorage pada sebagian halaman (akan dirapikan fase 6) dan ada inline logout handler.
- Verifikasi penuh butuh env Supabase dev yang valid.

## Langkah manual untuk owner (WAJIB)
1. **Rotasi secret segera** (karena `.env` pernah ter-track): ganti `JWT_SECRET`, password DB Supabase, `SUPABASE_SERVICE_ROLE_KEY`/anon key sesuai kebutuhan, `CRON_SECRET`, `DEVICE_API_KEY`, dan kredensial lain yang pernah ada di `.env`.
2. **Set env di Vercel (Production/Preview/Development sesuai kebutuhan)**:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only, jangan pernah ke frontend)
   - `JWT_SECRET` (>= 32 char)
   - `CRON_SECRET`
   - `DEVICE_API_KEY` (jika nanti dipakai)
   - `CORS_ORIGIN` (domain produksi)
   - `NODE_ENV=production`
3. **Deploy** setelah env terpasang.
4. **Pastikan aplikasi berjalan normal** (login guru/admin, dashboard, absensi, traffic).
5. **Baru jalankan SQL RLS manual** di Supabase SQL Editor: `backend/migrations/manual/003_enable_rls.sql`.
6. **Bersihkan riwayat git** untuk menghapus `.env` dari history (contoh: `git filter-repo` / BFG) lalu force-push **oleh owner**. Semua collaborator harus re-clone/reset setelah histori ditulis ulang.
7. **Jangan** gunakan service_role key di frontend/browser.

## Panduan ambil env Supabase (nama variabel)
Di Supabase Dashboard (project yang dipakai):
- `SUPABASE_URL`: Project Settings > API > Project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: Project Settings > API > Project API keys > `service_role` (rahasia, server-only).
- `DATABASE_URL` (opsional untuk migrasi lokal/script pg): Project Settings > Database > Connection string.
- `JWT_SECRET` aplikasi ScanGo: buat nilai acak kuat sendiri (minimal 32 karakter), **bukan** anon key.

Catatan: jangan tempel nilai secret ke chat/log/commit. Simpan di Vercel Environment Variables dan `.env` lokal (yang sudah di-ignore).

## Keputusan tambahan (asumsi)
- Karena user memilih login siswa tetap aktif, server mengizinkan login siswa tetapi guard endpoint tetap mengikuti matriks. Halaman dashboard/admin tetap ditolak di API untuk siswa (403) kecuali endpoint owner-NIS.
- Karena user memilih flow tap keluar jangan diubah, validasi keamanan ditambahkan tanpa mengubah state machine tap.
- `register-bulk` menerima role `student|teacher` (sesuai enum spec) namun endpoint tetap teacher/admin-only.

## Status verifikasi sementara
- `node --check` lulus untuk file backend yang diubah pada fase 1-5.
- Smoke test lokal fase 1 lulus untuk 401/403/owner-check dasar (tanpa mutasi DB).
- Smoke test fase 2 memastikan respons user tidak mengandung field `password`.
- Smoke test fase 4 memastikan cron endpoint fail-closed / 401 untuk secret salah.
- Uji penuh dengan Supabase dev env belum dijalankan karena env dev belum disediakan di workspace ini.


## Panduan cepat env Supabase (untuk user)
1. Buka https://supabase.com/dashboard lalu pilih project.
2. **SUPABASE_URL**: Settings (ikon gear) > API > *Project URL*.
3. **SUPABASE_SERVICE_ROLE_KEY**: Settings > API > *Project API keys* > copy **service_role** (secret). Simpan hanya di server/Vercel env, jangan di frontend.
4. (Opsional) **DATABASE_URL**: Settings > Database > Connection string (untuk tool migrasi lokal).
5. Buat `JWT_SECRET` sendiri (random >= 32 char), mis. lewat password manager/generator; jangan pakai key Supabase.
6. Isi `.env` lokal dari `.env.example` (file `.env` sudah di-ignore). Untuk Vercel: Project > Settings > Environment Variables.

## Catatan penting
- Saya tidak membaca/menyalin isi `.env`. Saya juga tidak menjalankan SQL migrasi RLS.
- Tes lokal yang dilakukan bersifat read-only; namun environment lokal yang aktif mungkin menunjuk ke DB yang dikonfigurasi di `.env`. Jangan gunakan env production untuk pengujian.
