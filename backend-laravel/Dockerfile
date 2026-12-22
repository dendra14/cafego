# Image produksi backend CaféGo (Laravel 12 + MongoDB) untuk hosting berbasis Docker (mis. Render).
# Semua kunci rahasia (APP_KEY, MONGODB_URI, JWT_SECRET, MIDTRANS_*) diisi lewat
# Environment Variables di dashboard hosting, TIDAK ikut ke dalam image.
# Nama image ditulis lengkap (docker.io/...) supaya juga jalan di Podman tanpa prompt short-name.
FROM docker.io/library/php:8.2-apache

# Ekstensi PHP yang dibutuhkan: mongodb (driver Atlas), zip, bcmath
RUN apt-get update \
 && apt-get install -y --no-install-recommends git unzip libssl-dev libzip-dev \
 && pecl install mongodb-2.5.11 \
 && docker-php-ext-enable mongodb \
 && docker-php-ext-install zip bcmath \
 && a2enmod rewrite headers \
 && rm -rf /var/lib/apt/lists/* /tmp/pear

# Apache melayani folder public/ dan membaca .htaccess Laravel
# (.htaccess meneruskan header Authorization: Bearer untuk JWT)
ENV APACHE_DOCUMENT_ROOT=/var/www/html/public
RUN sed -ri 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/sites-available/*.conf \
 && sed -ri 's!/var/www/!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/apache2.conf \
 && sed -ri 's!AllowOverride None!AllowOverride All!g' /etc/apache2/apache2.conf

COPY --from=docker.io/library/composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /var/www/html

# Install dependency dulu (lapisan cache), baru salin kode
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction

COPY . .
RUN composer dump-autoload --optimize --no-dev \
 && mkdir -p storage/logs storage/framework/cache/data storage/framework/sessions storage/framework/views bootstrap/cache \
 && php artisan package:discover --ansi \
 && chown -R www-data:www-data storage bootstrap/cache

COPY docker/start.sh /usr/local/bin/start.sh
CMD ["sh", "/usr/local/bin/start.sh"]
