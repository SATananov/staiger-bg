# System Architecture v1.0

## Компоненти
Next.js App Router / React / TypeScript / Tailwind → публични маршрути с locale и отделна администрация → сървърни услуги с валидиране → Supabase PostgreSQL, Storage, Auth. Netlify хостинг; GitHub private version control. Локален Python importer в `Desktop/STAIGER-BG-MIGRATION` със SQLite/JSON и файлов архив. Не е зависимост на публичния сайт.

## Граници
Публичната част чете само публикувани записи и одобрени медии. Администрацията използва проверена служебна идентичност и минимални права. Запитванията минават през сървърна операция с rate limit, валидиране и контрол на достъпа. Никакви service-role ключове в браузъра. RLS е независима защита, не заместител на сървърната авторизация.

## Данни и локализация
Стабилни ID/slug независимо от езика; интерфейсните речници са в кода, съдържанието и преводите в базата. Проверка на равенство на ключовете и липсващи преводи. Без тих fallback към български на друг език. Числови параметри и единици се пазят отделно от етикетите. Съществуващият i18n код се инспектира преди рефакториране.

## Публикуване и кеш
Публикуването е отделна атомарна операция; публичният каталог чете одобрена ревизия. Промени в статусите трябва да достигат публичния сайт без нов deploy; механизмът за динамично четене/инвалидация на кеша се доказва на staging. Целево обновяване до 60 секунди (предложение, за потвърждение).

## Среда и собственост
Локална разработка, отделна staging база и production база; отделни ключове и buckets. Тестовият Netlify сайт остава на foundation branch, новият branch не се публикува без решение. Фирмата контролира production акаунтите, домейна, резервните копия и достъпа. Разходите и плановете се уточняват преди покупка.

## Надеждност
При недостъпна база не показваме измислена наличност; контролирана грешка и телефонен контакт. Структурирани логове без клиентски данни или тайни. Наблюдение, резервни копия и тестово възстановяване. Пренасочвания от старите URL, sitemap/hreflang, canonical и noindex за тестова среда (noindex не е контрол на достъпа).

## Phase 02.5 frontend localization

Публичните UI низове и SEO етикети са централизирани в типизиран речник за `bg`, `en`, `el` и `sr`; имената на каталожните категории имат същия езиков обхват. Locale layout задава `html lang`; навигацията и локализираните компоненти остават в App Router границите. Езиковият контрол сменя само първия locale сегмент и запазва останалия път, query параметрите и hash.

M00–M09 FINAL LOCKED (2026-12-10). M09 checkpoint: `STAIGER_BG_M09_FINAL_LOCKED_20261210_064722.zip`, SHA-256 `3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d`. M09 не е импортиран в production Supabase; M10 остава предстояща интеграция.

## PHASE 06 isolated authentication foundation (2026-12-10)

Служебните маршрути са в `/admin`; публичният сайт остава без sign-up и без административна навигация. `@supabase/ssr` отделя browser и request-scoped server clients; `proxy.ts` само освежава сесия, а страниците/actions/API независимо проверяват Auth user, DB role, разрешение и AAL2. Service-role клиентът е `server-only` и се използва само за покани и private Storage операции след server guard. Нова migration `20261210000300_phase06_auth_authorization.sql` изисква AAL2 в съществуващия `private.has_role`, добавя owner-controlled invite lifecycle и тесни медийни RPC функции; Phase 04/05 migration файловете не се променят. Изолираната фаза няма реален Auth/Storage runtime acceptance или remote connection; см. [PHASE 06 Auth & Authorization](PHASE_06_AUTH_AUTHORIZATION_BG.md).

## PHASE 04 application DB boundary (2026-12-10)

Новата миграция държи приложните таблици в Supabase API schema `public` и служебни роли, audit, import/provenance и history в `private`, която не е exposed. Съществуващият Next.js каталог продължава да използва локалните demo services; пакетът няма Supabase SDK или ключове. Изпитването е standalone PostgreSQL 16 с Auth stub; реален Supabase staging потвърждава claims/PostgREST преди следващите фази.
