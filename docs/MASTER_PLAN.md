# STAIGER BG — Master Plan v1.0

Дата: 07.12.2026 | Статус: работна спецификация, подлежи на одобрение от собственика.

## Базова версия
- FOUNDATION V1.0 / PHASE 02.4: `c2a3b5f5123932cfc0d2e83eeea1d7b77ca08a55` на `feature/web-foundation`.
- `main`: `a28d101f25aa28a4863538f0eab1001205f63830`.
- Работен branch: `feature/cosmetic-refinement`. Netlify демонстрацията остава непроменена.
- STEP 00 и 01: PASS според локалните отчети. STEP 02: документация, предстои локално приемане.

## Цел
Фирмен каталог и защитено управление на съдържанието и машинния парк. Наемите са водещи, продажбите втори. Без клиентски регистрации, количка, плащания или автоматично потвърждаване на наеми. Телефонът е основен канал, запитванията са допълнителен канал.

## Етапи и зависимости
| Фаза | Резултат | Статус / зависимост |
|---|---|---|
| 01–02.4 | Техническа и визуална основа | LOCKED |
| 02.5 | Публичен BG/EN/EL/SR интерфейс, наеми първи, брандинг | LOCKED |
| 03 / M00–M09 | Legacy инвентар и миграционен checkpoint | FINAL LOCKED; без production импорт |
| 04 | PostgreSQL модел и миграции | FOUNDATION LOCKED; cloud acceptance obligations запазени |
| 05 | Storage и стандарт за медии | FOUNDATION LOCKED; malware/PDF и форматни ограничения остават |
| 06 | Служебна автентикация, роли, RLS | FOUNDATION LOCKED; част от cloud acceptance остава |
| 07 | Responsive администрация и Legacy Import Center основа | Изолирана реализация; не LOCKED до независим преглед и controlled Apply |
| 08 | Каталог и техническа документация | След PHASE 07; 08.1–08.9 |
| M10-PILOT | Контролиран пилот с M09 източници в Supabase DEV | След PHASE 08, преди PHASE 09; отделно разрешение, не изпълнява се в PHASE 07 |
| 09 | Fleet, наличност и резервации | След одобрен пилот и PHASE 08 |
| 10 | Преводи и одобрение | След каталожните модели |
| 11 | Клиентски комуникации | След auth и catalogue foundations |
| 12 / M10 | Пълен legacy каталоген импорт | След пилот и PHASE 09–11; human review, idempotency, reconciliation |
| 13 | Търсене, SEO, пренасочвания, производителност | След проверено съдържание |
| 14 | Security и acceptance audit | След PHASE 02.5–13 |
| 15 | Production и rollback rehearsal | След PHASE 14 и одобрение на собственика |

02.5 и 03 могат да се изпълняват независимо. След документацията: предварителен модел на данните, пилотно discovery, инвентар, уточняване на схемата. Не се създава production база предварително.

## Обхват след първата версия
PDF оферти, сравнение, локални избрани, QR, разширена статистика и сервизна история — отделно одобрение. Базовите статуси, предотвратяването на конфликтни резервации и експортът са основни изисквания. Не изграждаме ERP, счетоводство или GPS проследяване.

## Контрол
Изолирани branches, малки проверими промени, тестове, документация, commit SHA, чисто дърво и синхронизация преди заключване. Публикуване само след одобрение. Планът не е доказателство за изпълнена функционалност.

## Състояние към 2026-12-10

- M00–M09: FINAL LOCKED. Контролният checkpoint е `STAIGER_BG_M09_FINAL_LOCKED_20261210_064722.zip` (SHA-256 `3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d`).
- M09 пакетът е локално тестван и заключен, но не е импортиран в production Supabase. M10 интеграцията остава предстояща.
- PHASE 02.5 е заключена. Следващата фаза е PHASE 07 Administration Panel & Legacy Import Center Foundation. Няма production промяна или legacy импорт.

## PHASE 07 — Administration Panel & Legacy Import Center Foundation

**Статус:** изолирана реализация; не е LOCKED, не е приложена към основния проект и не е независимо одобрена.

Резултатът е responsive, защитена административна обвивка, role-aware навигация, живи dashboard броячи през потребителска Supabase сесия/RLS и read-only M09 provenance изглед. Бъдещите каталожни, медийни, търговски и импортиращи екрани се маркират като планирани. Не се изпълняват database writes, legacy imports, publication, uploads, cloud changes или пилотни операции.

M09 остава отделен checkpoint `STAIGER_BG_M09_FINAL_LOCKED_20261210_064722.zip` с SHA-256 `3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d`. Историческите източникови метрики не са live inventory и не са публикационни факти.

Подробен обхват и ограничения: [PHASE 07 implementation](PHASE_07_ADMINISTRATION_FOUNDATION_BG.md) и [Legacy Import Center integration](LEGACY_IMPORT_CENTER_INTEGRATION_BG.md). Приемането, M10-PILOT и PHASE 08–15 зависят от отделните gate-ове в тази спецификация.

## Следващи контролни точки

- **PHASE 08:** 08.1 Machine Dossier Foundation; 08.2 Categories & Dynamic Specifications; 08.3 Images & Galleries; 08.4 Technical Documentation & Uploads; 08.5 Central Document Library; 08.6 Technical Intelligence (PDF/OCR); 08.7 Review & Publication Workflow; 08.8 Legacy Mapping & Import Compatibility; 08.9 Functional Acceptance.
- **M10-PILOT:** след PHASE 08 и преди PHASE 09, върху действителни M09 source records в Supabase DEV. Sample size се избира след dataset analysis. Нужни са отделно разрешение, recovery/idempotency/reconciliation проверки и human-only duplicate/commercial/media/publication review. PHASE 07 не създава pilot records.
- **PHASE 12 / M10 full integration:** full import остава PHASE 12; повторен импорт не трябва да дублира pilot records. Media volume и storage/transfer cost се измерват преди качване; paid infrastructure промяна изисква отделно одобрение.

## PHASE 04 — приложна база (2026-12-10)

Приложният PostgreSQL модел и миграция са реализирани в изолирания пакет `STAIGER_BG_PHASE_04_COMPLETE_IMPLEMENTATION.zip`. Пакетът е независимо тестван на PostgreSQL 16 със synthetic данни; не е приложен към сайта и няма remote Supabase връзка. M09 миграционният checkpoint остава отделен и заключен. PHASE 04 delivery не стартира M10. Подробности и ограничения: `docs/database/PHASE_04_ARCHITECTURE_BG.md`.
