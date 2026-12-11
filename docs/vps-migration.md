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

## Cara kerja

1. Push ke `main` → GitHub Actions (`.github/workflows/deploy-vps.yml`)
   membangun image dan menyimpannya di `ghcr.io/rezanje/biolink-pro`
   (`:latest` dan `:<commit>`). Build tidak memakai CPU VPS.
2. Di VPS, project **biolink-pro** di Hostinger Docker Manager
   (`/docker/biolink-pro/`) menjalankan `deploy/docker-compose.yml`.
   "Update" project = tarik `:latest` lalu jalankan ulang container.
3. Traefik (project `traefik`) membaca label container dan mengarahkan
   domain di label router ke port 3000, sama seperti `gentanala-erp`.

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

- `APP_ENV=production` diset di environment project. Kode memakai `APP_ENV`, lalu
  `VERCEL_ENV`; kalau dua-duanya kosong, build produksi tetap dianggap
  production, jadi `/api/ar/status` tidak pernah terbuka tanpa sengaja.
- Supabase paket gratis: database 500 MB, egress 5 GB/bulan, 50 ribu user
  aktif/bulan. Pantau di Supabase → Usage; kalau mendekati batas, upgrade ke Pro.
