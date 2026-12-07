FROM php:8.3-cli-alpine

RUN apk add --no-cache \
        libpng-dev \
        libjpeg-turbo-dev \
        libwebp-dev \
        freetype-dev \
        postgresql-dev \
        oniguruma-dev \
        curl-dev \
        unzip \
    && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install -j$(nproc) \
        pdo \
        pdo_mysql \
        pdo_pgsql \
        gd \
        mbstring \
        curl

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app
COPY composer.json /app/composer.json
RUN composer install --no-dev --optimize-autoloader --no-interaction --prefer-dist

COPY . /app

RUN mkdir -p /app/data /app/data/tenants /app/data/logs /app/data/cache /app/data/cache/kv /app/data/cache/media /app/data/queue /app/assets/lojas \
    && chmod -R 775 /app/data /app/assets/lojas \
    && php /app/scripts/compress_assets.php

RUN { \
        echo 'display_errors = Off'; \
        echo 'display_startup_errors = Off'; \
        echo 'expose_php = Off'; \
        echo 'log_errors = On'; \
        echo 'error_log = /app/data/logs/php_error.log'; \
        echo 'session.cookie_httponly = 1'; \
        echo 'session.cookie_secure = 1'; \
        echo 'session.cookie_samesite = Lax'; \
    } > /usr/local/etc/php/conf.d/security.ini

ENV PHP_CLI_SERVER_WORKERS=24
ENV PZ_WORKER_DAEMON=1

EXPOSE 8080

CMD ["sh", "-c", "(while true; do PZ_WORKER_DAEMON=1 php /app/worker.php >> /app/data/logs/worker.log 2>&1; sleep 2; done) & exec php -S 0.0.0.0:${PORT:-8080} router.php"]
