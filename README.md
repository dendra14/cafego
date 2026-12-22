# CaféGo — Sistem Pemesanan Self-Service Cafe Berbasis Web

Tugas besar mata kuliah **Pemrograman Web Lanjutan** — Informatika, Universitas Primakara.

Pelanggan memesan dari smartphone tanpa login, membayar dengan **QRIS (Midtrans Sandbox)**, dan pesanan
baru masuk ke antrean kasir **setelah pembayaran terverifikasi** (payment-first flow).

| Lapisan | Teknologi |
|---|---|
| Frontend (`frontend/`) | Next.js 16 (React 19, TypeScript), Tailwind CSS 4 |
| Backend (`backend-laravel/`) | Laravel 12 REST API (JSON), JWT (`php-open-source-saver/jwt-auth`) |
| Database | MongoDB Atlas (`mongodb/laravel-mongodb`) |
| Pembayaran | Midtrans Core API — QRIS (sandbox) + webhook bertanda tangan SHA-512 |

## Fitur

**Customer (tanpa login)** — katalog menu dengan pencarian & filter kategori, keranjang tersimpan di browser,
checkout (nama, meja, catatan), QRIS dinamis dengan hitung mundur 15 menit, pelacakan status pesanan.

**Kasir** — antrean pesanan terbayar (terlama dulu, refresh otomatis), ubah status *dibayar → diproses → selesai*,
perbarui stok.

**Owner** — semua hak kasir, ditambah dashboard omset/HPP/laba kotor & menu terlaris, laporan
harian/mingguan/bulanan (bisa dicetak), CRUD menu, riwayat pesanan (filter tanggal/status, pencarian,
pagination), kelola akun admin (registrasi, aktif/nonaktif).

**Admin** — login JWT (8 jam, rate limit 5×/menit), logout mencabut token, lupa/reset password via email.

## Menjalankan secara lokal

Prasyarat: PHP 8.2 + ekstensi `mongodb` (≥ 2.5), `sodium`, `openssl`, `mbstring`, `fileinfo`, `zip`;
Composer; Node.js LTS.

```bash
# Backend (terminal 1)
cd backend-laravel
composer install
cp .env.example .env          # isi MONGODB_URI, MIDTRANS_SERVER_KEY & MIDTRANS_SIGNATURE_KEY
php artisan key:generate
php artisan jwt:secret
php artisan migrate           # membuat index MongoDB
php artisan db:seed           # hanya untuk database kosong
php artisan serve --port=8000

# Frontend (terminal 2)
cd frontend
npm install
echo NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1 > .env.local
npm run dev                   # http://localhost:3000
```

Akun bawaan seeder: `owner01` / `password123` dan `kasir01` / `password123`.

Catatan:
- IP komputer harus terdaftar di **Network Access** MongoDB Atlas.
- Pesanan yang tidak dibayar dikedaluwarsakan otomatis setiap ada pesanan baru. Opsional,
  `php artisan schedule:work` menjalankan pembersihan setiap menit.
- Secara lokal `MAIL_MAILER=log`, jadi email reset password (berisi tautannya) ditulis ke
  `backend-laravel/storage/logs/laravel.log`. Isi pengaturan SMTP di `.env` untuk email sungguhan.
- Webhook Midtrans tidak bisa menjangkau `localhost`. Untuk demo pembayaran lokal, buka backend ke internet
  dengan tunnel (mis. `cloudflared tunnel --url http://127.0.0.1:8000`), lalu isi
  `MIDTRANS_NOTIFICATION_URL=https://<tunnel>/api/v1/payments/notification` di `.env`. Alamat ini dikirim per
  transaksi (header `X-Override-Notification`), jadi dashboard Midtrans tidak perlu diubah. Bayar QR lewat
  Midtrans Payment Simulator (simulator.sandbox.midtrans.com → QRIS).
- `MIDTRANS_SIGNATURE_KEY` diisi dengan *Signature Secret Key* (dashboard → Settings → Access Keys) untuk
  memverifikasi signature webhook. Bila signature tidak cocok, status transaksi diverifikasi ulang lewat
  Midtrans Get Status API.

## Pengujian otomatis

```bash
cd backend-laravel
php artisan test
```

51 feature test (PHPUnit) mencakup skenario **TC-01 s/d TC-16** pada dokumen SRS/SDS, ditambah uji
keamanan (NoSQL injection, XSS, otorisasi role, akun nonaktif, kebocoran HPP). Test memakai database
terpisah **`cafego_test`** (dengan pengaman: test berhenti bila nama database tidak berakhiran `_test`)
dan memalsukan Midtrans (`Http::fake`), sehingga data asli dan transaksi sandbox tidak tersentuh.

## Endpoint API (`/api/v1`)

| Method | Endpoint | Akses |
|---|---|---|
| POST | `/auth/login`, `/auth/forgot-password`, `/auth/reset-password` | Publik (rate limited) |
| GET | `/auth/me` · POST `/auth/logout` | Admin |
| POST | `/auth/register` · GET `/users` · PATCH `/users/{id}/status` | Owner |
| GET | `/menus`, `/menus/{id}` | Publik (HPP hanya untuk Owner) |
| POST/PUT/DELETE | `/menus`, `/menus/{id}` | Owner |
| PATCH | `/menus/{id}/stock` | Owner, Kasir |
| POST | `/orders` · GET `/orders/{kode}` · POST `/orders/{kode}/cancel` | Publik |
| GET | `/orders` · PATCH `/orders/{id}/status` | Owner, Kasir |
| POST | `/payments/notification` | Midtrans (signature SHA-512) |
| GET | `/dashboard/summary`, `/revenue`, `/topmenus`, `/report` | Owner |

## Tim

| Peran | Nama |
|---|---|
| Project Lead & Integration Engineer | I Gusti Ngurah Agung Aryamada |
| Backend & API Engineer | I Gede Ade Hendra Juniantara Putra |
| Frontend Engineer | Putu Gede Arya Manik Mas |
