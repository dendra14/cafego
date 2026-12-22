# Deploy CaféGo: backend di VPS (Podman) + frontend di Vercel

```text
Pengunjung ──> https://<nama>.vercel.app          (frontend Next.js, Vercel)
                    │  panggil API (HTTPS + CORS)
                    ▼
               https://cafego-api.<ip>.sslip.io   (VPS)
               caddy :443 ──> backend :8080 (Laravel, internal)
                                  │
                       MongoDB Atlas + Midtrans (sandbox)
```

| Container (VPS) | Isi | Port |
|---|---|---|
| `caddy` | Reverse proxy + HTTPS otomatis (Let's Encrypt) | 80, 443 (publik) |
| `backend` | Laravel 12 + Apache + driver MongoDB | 8080 (internal saja) |

Backend wajib HTTPS karena halaman Vercel memakai HTTPS (browser memblokir API `http`).

## Syarat VPS

- Ubuntu 24.04 atau Debian 12 (Podman 4+), RAM minimal 1 GB.
- Akses root / sudo lewat SSH.
- Port 80 dan 443 terbuka (cek juga firewall di panel penyedia VPS) dan tidak dipakai web server lain.
- MongoDB Atlas → Network Access mengizinkan IP VPS (atau `0.0.0.0/0`).

## 1. Backend di VPS

```bash
curl -fsSL https://raw.githubusercontent.com/dendra14/cafego/main/deploy/setup-vps.sh -o setup-vps.sh
sudo bash setup-vps.sh          # pasang Podman, clone ke /opt/cafego, buat alamat API, lalu minta kunci

# Taruh file backend.env (dikirim lewat chat pribadi, berisi kunci rahasia):
sudo cp ~/backend.env /opt/cafego/deploy/backend.env

sudo bash /opt/cafego/deploy/setup-vps.sh   # build + jalan (5–10 menit pertama kali)
```

Di akhir, skrip mencetak **Alamat API**, mis. `https://cafego-api.203-0-113-10.sslip.io/api/v1`.
Cek: `<alamat>/api/v1/menus` harus menampilkan data menu.

## 2. Frontend di Vercel

- Import repo / `vercel` CLI dengan **Root Directory: `frontend`** (Framework: Next.js, otomatis).
- Environment Variable: `NEXT_PUBLIC_API_URL` = Alamat API dari langkah 1 (diakhiri `/api/v1`).
- Deploy, lalu catat alamatnya, mis. `https://cafego.vercel.app`.

## 3. Izinkan alamat Vercel di backend (CORS)

```bash
sudo nano /opt/cafego/deploy/.env
#   FRONTEND_ORIGIN=https://cafego.vercel.app      (boleh beberapa, pisahkan koma)
sudo bash /opt/cafego/deploy/setup-vps.sh
```

Skrip otomatis mengisi `APP_URL`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`, dan
`MIDTRANS_NOTIFICATION_URL` di `backend.env` dari `deploy/.env`. Jangan ubah keempatnya manual.

## Perintah sehari-hari

```bash
cd /opt/cafego/deploy
sudo podman-compose ps                 # status container
sudo podman-compose logs -f backend    # log backend (atau caddy)
sudo podman-compose restart backend    # restart backend
sudo bash setup-vps.sh                 # UPDATE: tarik kode terbaru dari GitHub lalu build ulang
```

## Catatan

- `deploy/.env` dan `deploy/backend.env` hanya ada di VPS dan sudah di-`.gitignore`. Jangan di-commit.
- Container tidak menjalankan `migrate`/`db:seed`: database Atlas dipakai bersama dan sudah berisi data.
- Punya domain sendiri untuk API? Arahkan A record ke IP VPS, ubah `SITE_ADDRESS` dan `PUBLIC_URL`
  di `deploy/.env`, jalankan skrip lagi, lalu perbarui `NEXT_PUBLIC_API_URL` di Vercel dan redeploy.
- `frontend/Dockerfile` tetap tersedia kalau suatu saat frontend ingin dijalankan di VPS juga.
