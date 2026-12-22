#!/usr/bin/env bash
# Pasang / perbarui BACKEND CaféGo di VPS (Ubuntu 24.04 atau Debian 12) memakai Podman.
# Frontend di-deploy terpisah ke Vercel.
# Jalankan sebagai root:   sudo bash setup-vps.sh
# Aman dijalankan berulang kali (untuk update / ganti alamat Vercel: jalankan lagi).
set -euo pipefail

REPO=https://github.com/dendra14/cafego.git
DIR=/opt/cafego

echo "== 1. Pasang Podman, podman-compose, git =="
if ! command -v podman >/dev/null || ! command -v podman-compose >/dev/null || ! command -v git >/dev/null; then
  apt-get update
  apt-get install -y podman podman-compose git curl
fi
# Nyalakan ulang container otomatis setelah VPS reboot
systemctl enable --now podman-restart.service 2>/dev/null || true

echo "== 2. Ambil kode dari GitHub =="
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  git clone "$REPO" "$DIR"
fi
cd "$DIR/deploy"

echo "== 3. Alamat API (deploy/.env) =="
if [ ! -f .env ]; then
  IP=$(curl -4 -fsS https://api.ipify.org || hostname -I | awk '{print $1}')
  HOST="cafego-api.${IP//./-}.sslip.io"
  printf 'SITE_ADDRESS=%s\nPUBLIC_URL=https://%s\nFRONTEND_ORIGIN=\nHTTP_PORT=80\nHTTPS_PORT=443\n' "$HOST" "$HOST" > .env
  echo "deploy/.env dibuat -> API: https://$HOST"
fi
grep -q '^FRONTEND_ORIGIN=' .env || echo 'FRONTEND_ORIGIN=' >> .env
PUBLIC_URL=$(grep '^PUBLIC_URL=' .env | cut -d= -f2-)
FRONTEND_ORIGIN=$(grep '^FRONTEND_ORIGIN=' .env | cut -d= -f2- | tr -d ' ')
FRONTEND_URL=${FRONTEND_ORIGIN%%,*}

echo "== 4. Kunci rahasia backend (deploy/backend.env) =="
if [ ! -f backend.env ]; then
  cp backend.env.example backend.env
  chmod 600 backend.env
  echo
  echo ">> Isi APP_KEY, MONGODB_URI, JWT_SECRET, MIDTRANS_SERVER_KEY, MIDTRANS_SIGNATURE_KEY di:"
  echo "   $DIR/deploy/backend.env   (atau timpa dengan file backend.env yang sudah disiapkan)"
  echo ">> Setelah itu jalankan lagi: sudo bash $DIR/deploy/setup-vps.sh"
  exit 0
fi
if grep -qE '^(APP_KEY|MONGODB_URI|JWT_SECRET|MIDTRANS_SERVER_KEY)=\s*$' backend.env; then
  echo "backend.env belum lengkap (APP_KEY / MONGODB_URI / JWT_SECRET / MIDTRANS_SERVER_KEY masih kosong)."
  exit 1
fi
chmod 600 backend.env

# Isi alamat otomatis dari deploy/.env (selalu ditimpa, jadi cukup ubah deploy/.env)
set_kv() {
  if grep -q "^$1=" backend.env; then sed -i "s#^$1=.*#$1=$2#" backend.env; else echo "$1=$2" >> backend.env; fi
}
set_kv APP_URL "$PUBLIC_URL"
set_kv MIDTRANS_NOTIFICATION_URL "$PUBLIC_URL/api/v1/payments/notification"
set_kv FRONTEND_URL "$FRONTEND_URL"
set_kv CORS_ALLOWED_ORIGINS "$FRONTEND_ORIGIN"
if [ -z "$FRONTEND_ORIGIN" ]; then
  echo "!! FRONTEND_ORIGIN di deploy/.env masih kosong: API jalan, tapi website Vercel belum diizinkan (CORS)."
  echo "   Setelah deploy Vercel, isi FRONTEND_ORIGIN=https://<nama>.vercel.app lalu jalankan skrip ini lagi."
fi

echo "== 5. Buka port 80 dan 443 (jika firewall ufw aktif) =="
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp
  ufw allow 443/tcp
fi

echo "== 6. Build dan jalankan container (backend + caddy) =="
podman-compose build
podman-compose down || true
podman-compose up -d
podman-compose ps

echo
echo "Selesai."
echo "Alamat API          : ${PUBLIC_URL}/api/v1   <- isi ke Vercel sebagai NEXT_PUBLIC_API_URL"
echo "Cek                 : ${PUBLIC_URL}/api/v1/menus"
echo "Frontend diizinkan  : ${FRONTEND_ORIGIN:-(belum diisi)}"
echo "Lihat log           : cd $DIR/deploy && sudo podman-compose logs -f backend"
