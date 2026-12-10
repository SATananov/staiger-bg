# STAIGER BG — PHASE 07 Administration Foundation

**Дата:** 10.12.2026
**Статус:** Controlled Apply, local tests and visual foundation acceptance completed; Git checkpoint pending. Cloud acceptance remains open.
**Baseline:** `feature/administration-panel` · `18adf03fb6e8307b2685788c3f9db5ec3c22894d`

## Обхват

Phase 07 добавя административен shell и Legacy Import Center основа върху Phase 06 Supabase Auth/SSR, role checks и AAL2. Навигацията е на български и оставя място за бъдещ locale provider. Публичните BG/EN/EL/SR страници и публичната навигация не се променят.

### Административна обвивка

- STAIGER BG лого, navy header и sidebar, restrained red accent, breadcrumbs, собствен профил/роли и текущият `logoutAction`.
- Desktop sidebar и keyboard-accessible collapsible mobile navigation с активен route state.
- Sidebar items филтрират според `hasPermission`; owner-only staff/audit и owner-only document destinations са скрити от други роли. Сървърните маршрути самостоятелно проверяват разрешенията и AAL2.
- Съществуващите login, activation, password recovery, MFA и staff workflows остават същите; shell-ът не въвежда отделна автентикация.

### Dashboard

Шест брояча използват сесийния Supabase server client и `count: exact, head: true` заявки към `machines`, `listings` и `media_assets`. Заявките са само за четене, под RLS и филтрират изтрити машини/оферти. Стойност 0 се показва само при успешен count отговор; query error, permission denial, unavailable data и not-implemented състояния са отделни.

M09 историческите броеве не се използват в dashboard. Административната активност се показва като неприлаган модул, защото няма използваем owner-only read contract към audit регистъра в текущата схема.

### Реално съществуващи и планирани интерфейси

`/admin/legacy` показва M09 checkpoint произход и исторически източникови метрики. Тези числа са обозначени като архивни: не са потвърден current fleet, current prices, availability, duplicate decisions, approvals или publication. Нито една M09 source row или media file не е копирана в приложния source repository.

`/admin/legacy/[view]` подготвя адреси за batches, source records, duplicates, specification review, missing data, media/commercial review, publication queue, history и storage assessment. Всеки екран показва explicit not-implemented state; няма import, merge, approve, publish, upload, storage plan или DB write action.

`/admin/workspace/[module]` подготвя защитени route integration points за machines, rentals, sales, categories, availability, media, documents, services, transport, projects, pages, translations, inquiries и settings. Пълен Machine CRUD, document processing/upload, OCR и publication остават в следващи фази.

## Данни и сигурност

- Няма нова dependency и няма migration/schema/RLS/Auth/Storage промяна.
- Dashboard заявките използват logged-in user's server client, не service-role client.
- Role-aware navigation е само представяне: dynamic routes изпълняват `requireStaffPage()` с permission-specific проверка и AAL2.
- Unknown dynamic module/view връща not-found след authentication/authorization gate.
- Съществуващите login, recovery, staff, MFA и media endpoints не се променят.
- Статичните M09 данни са provenance labels; няма legacy dataset export или import.
- File-selection foundation пази metadata само в браузърния component state; файлът не се чете или изпраща.

## M09 provenance

Архивът `STAIGER_BG_M09_FINAL_LOCKED_20261210_064722.zip` е read-only проверен спрямо SHA-256 `3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d`. Вътрешният checkpoint manifest отбелязва `M09_FINAL_LOCKED`, 4 345 project inventory files и отделен project inventory digest `e0c6042d70beb4a894521b1484c7d13d5f7ba0189888ce63c9e1377f333950b4`. Import manifest съдържа 28 dataset entries / 43 448 rows; релational manifest отделно посочва 36 tables. Това са две различни serialized dataset групи и не бива да се сумират или представят като application records. M09 full checkpoint dataset rows/media не са извлечени към приложния проект.

## Acceptance status

Проверяват се: role navigation policy, dynamic-route authorization, live count states, explicit unavailable/error/empty states, исторически/live metric separation, responsive shell implementation, M09 hash provenance и неизменност на трите предходни migration files. Локалните тестове и build са само implementation checks; те не са cloud role matrix, mobile browser acceptance, SMTP, RLS or DEV acceptance.

Остава отделно проверка през браузър на desktop/mobile, независим package review, controlled Apply и пълните PHASE 04–06 cloud acceptance задачи, изброени в `PHASE_06_CLOUD_ACCEPTANCE.md`.

## Архитектурни ограничения

- Числата от M09 не се изобразяват като live inventory.
- Импортът и проверката на идемпотентност/recovery са само в бъдещ M10-PILOT.
- Изборът на файл не качва или обработва файл.
- Не се показват операции без приложен handler.
- PHASE 07 не променя Supabase DEV, Production, Netlify или GitHub.
