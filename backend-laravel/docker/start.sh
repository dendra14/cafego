#!/bin/sh
# Dijalankan setiap container start.
set -e

# Hosting (Render dsb.) memberi nomor port lewat variabel PORT
PORT="${PORT:-8080}"
sed -i "s/^Listen .*/Listen ${PORT}/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:[0-9]*>/<VirtualHost *:${PORT}>/" /etc/apache2/sites-available/000-default.conf

# Cache config & route dari Environment Variables hosting.
# Sengaja TIDAK menjalankan migrate/seed: database Atlas dipakai bersama dan sudah berisi data.
php artisan config:cache
php artisan route:cache

exec apache2-foreground
