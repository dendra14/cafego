#!/usr/bin/env bash
# Pasang / perbarui CaféGo di VPS (Ubuntu 24.04 atau Debian 12) memakai Podman.
# Jalankan sebagai root:   sudo bash setup-vps.sh
# Aman dijalankan berulang kali (untuk update: jalankan lagi, kode ditarik ulang dari GitHub).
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

echo "== 3. Alamat website =="
if [ ! -f .env ]; then
  IP=$(curl -4 -fsS https://api.ipify.org || hostname -I | awk '{print $1}')
  HOST="cafego.${IP//./-}.sslip.io"
  printf 'SITE_ADDRESS=%s\nPUBLIC_URL=https://%s\nHTTP_PORT=80\nHTTPS_PORT=443\n' "$HOST" "$HOST" > .env
  echo "deploy/.env dibuat -> https://$HOST"
fi
PUBLIC_URL=$(grep '^PUBLIC_URL=' .env | cut -d= -f2-)

echo "== 4. Kunci rahasia backend =="
if [ ! -f backend.env ]; then
  cp backend.env.example backend.env
  sed -i "s#https://cafego.203-0-113-10.sslip.io#${PUBLIC_URL}#g" backend.env
  chmod 600 backend.env
  echo
  echo ">> Isi APP_KEY, MONGODB_URI, JWT_SECRET, MIDTRANS_SERVER_KEY, MIDTRANS_SIGNATURE_KEY di:"
  echo "   $DIR/deploy/backend.env   (contoh: nano $DIR/deploy/backend.env)"
  echo ">> Setelah itu jalankan lagi: sudo bash $DIR/deploy/setup-vps.sh"
  exit 0
fi
if grep -qE '^(APP_KEY|MONGODB_URI|JWT_SECRET|MIDTRANS_SERVER_KEY)=\s*$' backend.env; then
  echo "backend.env belum lengkap (APP_KEY / MONGODB_URI / JWT_SECRET / MIDTRANS_SERVER_KEY masih kosong)."
  exit 1
fi

echo "== 5. Buka port 80 dan 443 (jika firewall ufw aktif) =="
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp
  ufw allow 443/tcp
fi

echo "== 6. Build dan jalankan container =="
podman-compose up -d --build
podman-compose ps

echo
echo "Selesai. Buka: ${PUBLIC_URL}"
echo "Cek API   : ${PUBLIC_URL}/api/v1/menus"
echo "Lihat log : cd $DIR/deploy && podman-compose logs -f backend"
