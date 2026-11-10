FROM php:8.3-apache-bookworm
RUN apt-get update \
    && apt-get install -y --no-install-recommends git unzip libicu-dev libonig-dev libzip-dev \
    && docker-php-ext-install -j"$(nproc)" intl mbstring pdo_mysql zip opcache \
    && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
WORKDIR /app
ENV COMPOSER_ALLOW_SUPERUSER=1
# Aucune commande Symfony ni connexion SQL pendant la construction.
COPY composer.json composer.lock symfony.lock ./
RUN composer install --no-interaction --prefer-dist --no-scripts --no-progress
COPY . .
# Valeurs d'exemple seulement ; les variables Compose ont priorité.
COPY .env.example .env
RUN mkdir -p var/cache var/log && chown -R www-data:www-data var
COPY docker/apache.conf /etc/apache2/sites-available/000-default.conf
EXPOSE 80
