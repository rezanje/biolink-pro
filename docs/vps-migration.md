# Migrasi hosting biolink-pro: Vercel → VPS

Aplikasi Next.js pindah ke VPS Hostinger. **Supabase tetap di cloud.**
Domain tetap `my.gentanala.com`; yang berubah hanya tujuan DNS-nya.

```
User ──► my.gentanala.com (A record → IP VPS)
            │
        Traefik (network_mode: host, SSL Let's Encrypt otomatis)
            │
   ┌────────┼───────────┬──────────┐
 biolink   ERP       store      AI agent, dll.
 (maks 1 CPU / 1 GB RAM)
            │
            ▼
   Supabase Cloud (DB, login, storage)
```

## Cara kerja (deploy otomatis)

1. Push / merge ke `main` → GitHub Actions (`.github/workflows/deploy-vps.yml`)
   membangun image dan menyimpannya di `ghcr.io/rezanje/biolink-pro`
   (`:<commit>` dan `:latest`). Build tidak memakai CPU VPS. Repo publik,
   jadi menit build GitHub Actions gratis.
2. Job `deploy` memanggil Hostinger API (`POST …/docker/biolink-pro/update`)
   dengan secret `HOSTINGER_API_TOKEN`: project menarik `:latest` dan
   menjalankan ulang container, lalu workflow menunggu sampai `healthy`.
   Kalau gagal, run di tab Actions merah dan menunjuk ke log hPanel.
3. Project **biolink-pro** di Hostinger Docker Manager (`/docker/biolink-pro/`)
   memakai `deploy/docker-compose.yml`. Traefik (project `traefik`) membaca
   label container dan mengarahkan domain di label router ke port 3000, sama
   seperti `gentanala-erp`.

**Penting:** selama project Vercel masih terhubung ke repo, satu merge ke `main`
men-deploy ke dua tempat sekaligus: Vercel production (`my.gentanala.com`) dan
VPS (kalau secret `HOSTINGER_API_TOKEN` ada).

Total dari push sampai live sekitar 5 menit. Hanya `main` yang membuat
`:latest`; branch lain tidak pernah live. Deploy manual tetap bisa: tombol
Deploy di hPanel, atau Actions → Deploy ke VPS → Run workflow (di `main`).

### API token Hostinger

hPanel → profil → Account information → API → New token (beri masa berlaku),
simpan sebagai repository secret `HOSTINGER_API_TOKEN`. Token punya akses
penuh ke akun Hostinger: jangan taruh di tempat lain, perpanjang sebelum
kedaluwarsa (kalau kedaluwarsa, job deploy gagal dengan 401).

## Environment

Diisi di hPanel → VPS → Docker Manager → biolink-pro → Environment.
Daftar lengkap ada di `deploy/env.example`. Nilai rahasia (service role key,
API key) hanya di sana, tidak di GitHub dan tidak di repo.

`NEXT_PUBLIC_*` ditanam saat build. Mengubahnya = ubah repository variable
(atau default di workflow) lalu build ulang.

## Urutan migrasi

1. **Uji di `new.gentanala.com`**
   - DNS: A record `new` → IP VPS.
   - Supabase → Authentication → URL Configuration → Redirect URLs: tambah
     `https://new.gentanala.com/**`.
   - Cek `https://new.gentanala.com/api/health` → `{"ok":true}`, lalu login,
     profil publik, tap NFC, dashboard, upload avatar.
2. **Cutover ke `my.gentanala.com`**
   - H-1: catat record `my` yang sekarang (ke Vercel), turunkan TTL ke 300.
   - Ganti `NEXT_PUBLIC_SITE_URL` ke `https://my.gentanala.com`, build ulang.
   - Di compose project (hPanel → Docker Manager → biolink-pro), ganti
     `Host(`new.gentanala.com`)` menjadi `Host(`my.gentanala.com`)`, lalu deploy.
   - Ganti record `my` → A record ke IP VPS. Traefik mengambil sertifikat
     dalam 1–2 menit setelah DNS sampai.
   - Google OAuth redirect URI `https://my.gentanala.com/api/calendar/callback`
     tetap terdaftar.
   - Vercel dibiarkan aktif beberapa hari sebagai cadangan.

## Rollback

- Domain: kembalikan record `my` ke nilai Vercel yang dicatat.
- Versi: di compose project, ganti `image:` ke
  `ghcr.io/rezanje/biolink-pro:<commit sebelumnya>`, lalu deploy.

## Catatan

- Di container, `request.url` berisi `0.0.0.0:3000`, bukan domain publik. Untuk
  redirect absolut atau cek origin, pakai `src/lib/request-origin.mjs`.
- Selama uji di `new.gentanala.com`, kontak yang disimpan dari sana memuat link
  `new.gentanala.com`. Jangan bagikan domain uji ke pelanggan.
- `APP_ENV=production` diset di environment project. Kode memakai `APP_ENV`, lalu
  `VERCEL_ENV`; kalau dua-duanya kosong, build produksi tetap dianggap
  production, jadi `/api/ar/status` tidak pernah terbuka tanpa sengaja.
- Supabase paket gratis: database 500 MB, egress 5 GB/bulan, 50 ribu user
  aktif/bulan. Pantau di Supabase → Usage; kalau mendekati batas, upgrade ke Pro.
