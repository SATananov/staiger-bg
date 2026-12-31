# Turnstile за публични запитвания

## Настройки

- NEXT_PUBLIC_TURNSTILE_SITE_KEY — публичният sitekey на Cloudflare widget.
- TURNSTILE_SECRET_KEY — secret key, само на сървъра.
- TURNSTILE_RATE_LIMIT_SECRET — отделна случайна тайна с поне 32 знака.
- TURNSTILE_ALLOWED_HOSTNAMES — незадължителен списък от точни hostnames, разделени със запетая. По подразбиране се използва hostname от NEXT_PUBLIC_SITE_URL.
- TURNSTILE_TEST_MODE=1 — разрешава официалните тестови secret keys само при NODE_ENV различно от production.

Създайте widget в Cloudflare за действителните домейни. Настройте променливите в средата на build и runtime. Не публикувайте secret key.

## Ограничения

Новата миграция 20270101000100_public_turnstile_limits.sql създава частна таблица и service_role RPC за споделено ограничение до 10 заявки на IP и вид за 5 минути и 300 общо за 5 минути. IP се хешира с HMAC. На Netlify се използва x-nf-client-connection-ip. Извън Netlify всички заявки споделят локален bucket. Допълнителният ограничител в процеса е best-effort. Съществуващите DB ограничения на записите остават активни.

За контактната форма проверката предхожда отваряне на локалния пощенски клиент. Контактният текст не се изпраща на нашия сървър.

## Тестове

node --experimental-strip-types --test scripts/test-turnstile.mjs

За реални Siteverify проверки с официалните тестови ключове задайте TURNSTILE_LIVE_TEST=1 преди същата команда. Изисква интернет достъп. Тестовите ключове са описани в официалната документация на Cloudflare.
