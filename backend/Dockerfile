FROM php:8.3-apache-bookworm AS extensions
RUN apt-get update \
    && apt-get install -y --no-install-recommends git unzip libicu-dev libonig-dev libzip-dev \
    && docker-php-ext-install -j"$(nproc)" intl mbstring pdo_mysql zip opcache \
    && rm -rf /var/lib/apt/lists/*

FROM extensions AS dependencies
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
WORKDIR /app
ENV COMPOSER_ALLOW_SUPERUSER=1
COPY composer.json composer.lock symfony.lock ./
RUN composer install --no-dev --no-interaction --prefer-dist --no-scripts --no-progress
COPY bin bin
COPY src src
RUN composer dump-autoload --no-dev --optimize --no-interaction

FROM php:8.3-apache-bookworm AS production
RUN apt-get update \
    && apt-get install -y --no-install-recommends libicu72 libonig5 libzip4 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=extensions /usr/local/lib/php/extensions/ /usr/local/lib/php/extensions/
COPY --from=extensions /usr/local/etc/php/conf.d/ /usr/local/etc/php/conf.d/
RUN cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && printf 'variables_order = EGPCS\n' > "$PHP_INI_DIR/conf.d/production-env.ini" \
    && sed -i 's/^Listen 80$/Listen 8080/' /etc/apache2/ports.conf \
    && install -d -o www-data -g www-data /var/run/apache2 /var/lock/apache2
WORKDIR /app
ENV APP_ENV=prod APP_DEBUG=0
COPY composer.json ./
COPY bin bin
COPY config config
COPY migrations migrations
COPY public public
COPY src src
COPY templates templates
COPY --from=dependencies /app/vendor vendor
COPY --from=dependencies /app/vendor/api-platform/symfony/Bundle/Resources/public public/bundles/apiplatform
COPY docker/apache.conf /etc/apache2/sites-available/000-default.conf
RUN sed -i 's/<VirtualHost \*:80>/<VirtualHost *:8080>/' /etc/apache2/sites-available/000-default.conf \
    && touch .env \
    && install -d -o www-data -g www-data var/cache var/log
USER www-data
EXPOSE 8080
CMD ["sh", "-ec", "php bin/console cache:warmup --no-interaction && exec apache2-foreground"]

FROM extensions AS development
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
WORKDIR /app
ENV COMPOSER_ALLOW_SUPERUSER=1
COPY composer.json composer.lock symfony.lock ./
RUN composer install --no-interaction --prefer-dist --no-scripts --no-progress
COPY . .
# Valeurs d'exemple seulement ; les variables Compose ont priorité.
COPY .env.example .env
RUN mkdir -p var/cache var/log && chown -R www-data:www-data var
COPY docker/apache.conf /etc/apache2/sites-available/000-default.conf
EXPOSE 80
