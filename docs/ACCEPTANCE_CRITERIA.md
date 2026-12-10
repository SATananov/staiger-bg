# Acceptance Criteria v1.0

Всички критерии са бъдещи gates, освен потвърдения baseline. Evidence: команден изход, тестов отчет, screenshots при визуални проверки, SHA и ограничения. FAIL блокира заключване, не се прикрива.

| Gate | Измерим критерий |
|---|---|
| G00 | FOUNDATION SHA непроменен; локален/remote foundation съвпадат; clean baseline. Потвърдено от локалния отчет. |
| G02.5 | Четири locale, еднакви ключове, всички публични страници проверени за смесени езици; BG/EN/EL/SR селектор; наем първи и червен; лога и За нас; desktop/mobile без overflow, hydration errors. |
| G03 | URL inventory, отчет за покритие и пропуски; source/hash за всеки архивен файл; пилот и ръчно сравнение; без обход на защити. |
| G04 | Миграции върху празна staging база, FK/unique/check тестове; конфликтни резервации отхвърлени и при конкурентни заявки; невалидни статуси/цени отхвърлени. |
| G05 | Оригинал запазен, размери/пропорции проверени, визуално одобрение на фон и цялост на машината, правилна галерия, непубликувани файлове недостъпни. |
| G06 | Anonymous няма административен достъп, editor не публикува/управлява роли, администратор няма owner права; MFA, RLS и директни API/Storage негативни тестове. |
| G07–08 | CRUD от desktop/mobile; preview, draft, publish, reorder, archive/restore; конкурентна редакция не губи данни; една машина/две оферти. |
| G09 | Статуси под снимката на четири езика; коректни transitions; връщане с потвърждение; отделна публична видимост; статус обновен без deploy. |
| G10 | Преводите са чернови до одобрение; числа, мерни единици и модели непроменени; липсващ превод не води до смесен език. |
| G11 | Правилни tel links, запитване без акаунт, поне един валиден контакт, контекст на машина, rate limit, частни записи, проверено служебно известие. |
| G12 | Dry run и повторен импорт без дублиране; съпоставени броеве, медии и източници; собственик потвърждава наличности, цени и права. |
| G13 | Филтри по реални параметри, стабилни URL, проверени redirects, sitemap/hreflang, мобилна производителност и достъпност; бюджети се определят след измерване. |
| G14 | Lint, typecheck, build, unit/integration/E2E, dependency/security audit; тест за restore, липса на нерешени критични/високи рискове. |
| G15 | Одобрение от фирмата, production конфигурация и права, резервни копия, rollback rehearsal, smoke тест след deploy; старият домейн не се променя предварително. |

За всяка фаза: scope, baseline, diff, tests, known limitations, approval, commit SHA, sync, clean tree. Не изискваме повторна пълна компилация за чисто документална промяна, но проверяваме че няма промени в изпълнимия код.

## PHASE 02.5 release gate

Пакетът за phase 02.5 трябва да е delta-only, да има baseline SHA-256 за всички 119 инвентаризирани изходни файла (вкл. девет untracked архитектурни документа), независимо проверени payload SHA-256, offline Apply/Rollback върху disposable clone, build/lint/typecheck и автоматична dictionary-key parity проверка за четирите езика. Визуалните ширини са 360, 390, 768, 1024, 1440 и 1920 px; ако browser връзката липсва, screenshots/визуален PASS не се заявяват.

M00–M09 FINAL LOCKED към 2026-12-10. M09 checkpoint: `STAIGER_BG_M09_FINAL_LOCKED_20261210_064722.zip`, SHA-256 `3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d`; няма production Supabase import.

## PHASE 04 database acceptance — 2026-12-10

Реалната SQL миграция и synthetic acceptance преминаха върху disposable PostgreSQL 16 без мрежа; проверени са ограничения, роли/RLS, невидимост на PII/provenance, role escalation отказ, резервации, audit и история. Резултатът не представлява Supabase platform acceptance. Website lint/typecheck/build/i18n/routes и disposable Apply/Rollback резултатите се записват в `PHASE_04_REPORT_BG.md` в delivery пакета.
