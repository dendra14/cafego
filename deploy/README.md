# Deploy CaféGo ke VPS dengan Podman

Tiga container berjalan di satu VPS:

| Container | Isi | Port |
|---|---|---|
| `caddy` | Reverse proxy + HTTPS otomatis (Let's Encrypt) | 80, 443 (publik) |
| `backend` | Laravel 12 + Apache + driver MongoDB | 8080 (internal saja) |
| `frontend` | Next.js 16 | 3000 (internal saja) |

Satu alamat untuk semuanya: `/api/*` diteruskan ke backend, sisanya ke frontend.
Database tetap MongoDB Atlas (tidak ada database di VPS).

## Syarat VPS

- Ubuntu 24.04 atau Debian 12 (Podman 4+). RAM minimal 1 GB (build frontend butuh memori; tambahkan swap kalau RAM 1 GB).
- Akses root / sudo lewat SSH.
- Port 80 dan 443 terbuka (cek juga firewall di panel penyedia VPS).
- MongoDB Atlas → Network Access mengizinkan IP VPS (atau `0.0.0.0/0`).

## Langkah

```bash
# 1. Di VPS: unduh dan jalankan skrip (pertama kali)
curl -fsSL https://raw.githubusercontent.com/dendra14/cafego/main/deploy/setup-vps.sh -o setup-vps.sh
sudo bash setup-vps.sh
```

Skrip memasang Podman, menyalin repo ke `/opt/cafego`, dan membuat alamat otomatis
`https://cafego.<ip-vps-dengan-strip>.sslip.io`. Lalu skrip berhenti dan meminta kunci rahasia.

```bash
# 2. Isi kunci rahasia (nilai dari backend-laravel/.env di laptop, TANPA tanda kutip)
sudo nano /opt/cafego/deploy/backend.env
#    APP_KEY, MONGODB_URI, JWT_SECRET, MIDTRANS_SERVER_KEY, MIDTRANS_SIGNATURE_KEY

# 3. Jalankan lagi: build + start (5–10 menit pertama kali)
sudo bash /opt/cafego/deploy/setup-vps.sh
```

Cek: buka alamat yang dicetak skrip, dan `<alamat>/api/v1/menus` harus menampilkan data menu.

## Perintah sehari-hari

```bash
cd /opt/cafego/deploy
sudo podman-compose ps                 # status container
sudo podman-compose logs -f backend    # log backend (atau frontend / caddy)
sudo podman-compose restart backend    # restart satu container
sudo bash setup-vps.sh                 # UPDATE: tarik kode terbaru dari GitHub lalu build ulang
```

## Catatan

- `deploy/.env` dan `deploy/backend.env` hanya ada di VPS dan sudah di-`.gitignore`. Jangan di-commit.
- Container tidak menjalankan `migrate`/`db:seed`: database Atlas dipakai bersama dan sudah berisi data.
- Punya domain sendiri? Arahkan A record ke IP VPS, lalu ganti `SITE_ADDRESS`/`PUBLIC_URL` di `deploy/.env`
  serta URL di `deploy/backend.env`, kemudian jalankan `setup-vps.sh` lagi (frontend perlu build ulang
  karena alamat API ditanam saat build).
- Webhook Midtrans otomatis memakai `MIDTRANS_NOTIFICATION_URL` di `backend.env`.
