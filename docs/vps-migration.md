# Migrasi hosting biolink-pro: Vercel → VPS

Rencana: aplikasi Next.js pindah ke VPS (Docker + Traefik yang sudah ada),
**Supabase tetap di cloud**. Domain tetap `my.gentanala.com`; yang berubah
hanya tujuan DNS-nya.

```
User ──► my.gentanala.com (DNS → IP VPS)
            │
        Traefik (SSL otomatis)
            │
   ┌────────┼──────────────┬──────────┐
 biolink   website       ERP       AI agent
 (container, maks 1 CPU / 1 GB RAM)
            │
            ▼
   Supabase Cloud (DB, login, storage)
```

Cara kerja deploy: setiap push ke `main`, GitHub Actions membangun image
Docker (bukan di VPS, supaya CPU VPS aman), menyimpannya di GitHub Container
Registry, lalu masuk ke VPS lewat SSH untuk menarik image dan menjalankannya.
Workflow ada di `.github/workflows/deploy-vps.yml` dan **tidak jalan** sebelum
variable `VPS_DEPLOY_ENABLED` diisi `true`.

File terkait:

| File | Isi |
|---|---|
| `Dockerfile` | Image produksi (Next.js `standalone`, Node 22 Alpine, user non-root, healthcheck) |
| `deploy/docker-compose.yml` | Container + label Traefik + batas CPU/RAM + rotasi log |
| `deploy/env.example` | Contoh isi `.env` di VPS |
| `src/app/api/health/route.ts` | `/api/health` untuk healthcheck |

---

## Langkah 0 — Bersihkan disk VPS (wajib)

Disk VPS sudah sekitar 87 GB dari 100 GB dan sempat menyentuh 99 GB. Target:
di bawah 70 GB sebelum mulai. Lihat dulu apa yang makan tempat:

```bash
df -h /
docker system df
du -xh / --max-depth=2 2>/dev/null | sort -h | tail -25
journalctl --disk-usage
```

Yang biasanya aman dibersihkan (cek dulu, jangan asal hapus):

```bash
docker builder prune -f          # cache build Docker
journalctl --vacuum-size=200M    # log sistem
docker image prune -f            # image tanpa tag (dangling)
```

Image, volume, atau backup milik ERP / website / AI agent jangan dihapus
kecuali yakin tidak dipakai.

## Langkah 1 — Cari nama network dan certresolver Traefik

Label Traefik di `docker-compose.yml` harus memakai nama yang sama dengan
Traefik yang sudah jalan. Cara paling gampang: contek dari aplikasi lain
yang sudah jalan (misalnya website Gentanala).

```bash
docker ps --format '{{.Names}}\t{{.Image}}'
```

```bash
docker inspect NAMA_CONTAINER_WEBSITE --format '{{json .Config.Labels}}' | tr ',' '\n' | grep traefik
```

```bash
docker inspect NAMA_CONTAINER_WEBSITE --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}'
```

Catat:

- **network** (contoh: `traefik-proxy`, `traefik`, `web`) → `TRAEFIK_NETWORK`
- **certresolver** dari label `...tls.certresolver=...` → `TRAEFIK_CERTRESOLVER`
- **entrypoint** dari label `...entrypoints=...` (biasanya `websecure`) → `TRAEFIK_ENTRYPOINT`

## Langkah 2 — Siapkan user deploy dan folder aplikasi di VPS

Sebagai root:

```bash
adduser --disabled-password --gecos "" deploy
```

```bash
usermod -aG docker deploy
```

```bash
mkdir -p /opt/biolink-pro && chown deploy:deploy /opt/biolink-pro
```

Catatan: anggota grup `docker` praktis punya akses setara root. User terpisah
ini supaya kunci GitHub Actions tidak langsung login sebagai root dan bisa
dicabut sendiri.

Buat file `.env` dari `deploy/env.example`, isi nilainya (salin dari Vercel →
Settings → Environment Variables), lalu kunci aksesnya:

```bash
nano /opt/biolink-pro/.env
```

```bash
chown deploy:deploy /opt/biolink-pro/.env && chmod 600 /opt/biolink-pro/.env
```

Untuk tahap uji, pakai subdomain sementara: `BIOLINK_DOMAIN=new.gentanala.com`
dan `NEXT_PUBLIC_SITE_URL=https://new.gentanala.com`.

## Langkah 3 — Kunci SSH untuk GitHub Actions

Di laptop (bukan di VPS):

```bash
ssh-keygen -t ed25519 -N "" -C github-actions-biolink -f biolink-deploy
```

Pasang kunci publiknya di VPS (sebagai root):

```bash
mkdir -p /home/deploy/.ssh && nano /home/deploy/.ssh/authorized_keys
```

(tempel isi `biolink-deploy.pub`, simpan)

```bash
chown -R deploy:deploy /home/deploy/.ssh && chmod 700 /home/deploy/.ssh && chmod 600 /home/deploy/.ssh/authorized_keys
```

Ambil fingerprint host VPS untuk `VPS_KNOWN_HOSTS` (di laptop):

```bash
ssh-keyscan -t ed25519 IP_VPS
```

Tes login dari laptop:

```bash
ssh -i biolink-deploy deploy@IP_VPS docker ps
```

## Langkah 4 — Isi secrets dan variables di GitHub

Repo → Settings → Secrets and variables → Actions.

**Secrets:**

| Nama | Isi |
|---|---|
| `VPS_HOST` | IP VPS |
| `VPS_USER` | `deploy` |
| `VPS_SSH_KEY` | isi file `biolink-deploy` (kunci privat) |
| `VPS_KNOWN_HOSTS` | hasil `ssh-keyscan` di langkah 3 |

**Variables** (nilai publik, ikut tertanam di build):

| Nama | Isi |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | sama dengan di Vercel |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | sama dengan di Vercel |
| `NEXT_PUBLIC_SITE_URL` | `https://new.gentanala.com` dulu, nanti `https://my.gentanala.com` |
| `NEXT_PUBLIC_ENABLE_AI_AVATAR` | sama dengan di Vercel (kosongkan kalau di Vercel tidak ada) |
| `VPS_DEPLOY_ENABLED` | `true` (isi terakhir, setelah semua siap) |

Secret server (`SUPABASE_SERVICE_ROLE_KEY`, API key Gemini/OpenRouter, Google
Calendar) **tidak** disimpan di GitHub; cukup di `/opt/biolink-pro/.env`.

## Langkah 5 — Uji di subdomain sementara

1. Di pengelola DNS `gentanala.com`, buat A record `new` → IP VPS.
2. Supabase → Authentication → URL Configuration → Redirect URLs: tambahkan
   `https://new.gentanala.com/**`. Site URL jangan diubah dulu.
3. Kalau mau tes Google Calendar: tambahkan
   `https://new.gentanala.com/api/calendar/callback` di Authorized redirect URIs
   OAuth client Google.
4. Jalankan workflow: GitHub → Actions → **Deploy ke VPS** → Run workflow
   (workflow harus sudah ada di `main`).
5. Cek: `https://new.gentanala.com/api/health` harus `{"ok":true}`, lalu coba
   login, buka profil publik, tap NFC, dashboard, upload avatar.

Lihat log di VPS kalau ada masalah:

```bash
docker logs --tail 100 -f biolink-pro
```

## Langkah 6 — Pindah domain (cutover)

1. **H-1:** di pengelola DNS, catat/screenshot record `my` yang sekarang
   (mengarah ke Vercel) dan turunkan TTL-nya ke 300 detik.
2. Ubah `NEXT_PUBLIC_SITE_URL` (GitHub variable) ke `https://my.gentanala.com`.
3. Di VPS, ubah `.env`: `BIOLINK_DOMAIN=my.gentanala.com` dan
   `NEXT_PUBLIC_SITE_URL=https://my.gentanala.com`.
4. Jalankan workflow **Deploy ke VPS** lagi (build ulang dengan URL baru).
5. Ganti record `my` → A record ke IP VPS (hapus CNAME Vercel kalau ada).
6. Traefik otomatis mengambil sertifikat SSL begitu DNS sampai ke VPS. Bisa
   ada jeda 1–2 menit untuk pengunjung yang sudah diarahkan ke VPS sebelum
   sertifikat jadi. Selama DNS menyebar, sebagian pengunjung masih ke Vercel,
   dan itu tidak masalah karena dua-duanya jalan.
7. Pastikan Google OAuth redirect URI `https://my.gentanala.com/api/calendar/callback`
   tetap ada.
8. **Vercel jangan dihapus** selama beberapa hari sebagai cadangan.

## Rollback

- **Masalah di domain:** kembalikan record `my` ke nilai Vercel yang dicatat
  di langkah 6.1.
- **Versi baru bermasalah:** di VPS, jalankan versi sebelumnya (daftar tag ada
  di `/opt/biolink-pro/deployed-images.log`):

```bash
cd /opt/biolink-pro && BIOLINK_IMAGE=ghcr.io/rezanje/biolink-pro:TAG_SEBELUMNYA docker compose up -d
```

## Catatan lain

- `APP_ENV=production` diset otomatis oleh `docker-compose.yml`. Kode memakai
  `APP_ENV`, lalu `VERCEL_ENV`; kalau dua-duanya kosong, build produksi tetap
  dianggap production, jadi `/api/ar/status` tidak pernah terbuka tanpa sengaja.
- Mengubah variabel `NEXT_PUBLIC_*` butuh build ulang (jalankan workflow).
  Mengubah secret server cukup edit `.env` lalu
  `docker compose up -d` di `/opt/biolink-pro`.
- Supabase paket gratis: database 500 MB, egress 5 GB/bulan, 50 ribu user
  aktif/bulan. Pantau di dashboard Supabase → Usage; egress biasanya habis
  duluan. Kalau mendekati batas, upgrade ke Pro.
