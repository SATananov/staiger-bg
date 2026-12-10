# Database Blueprint v1.0 — предварителен модел

Не е SQL миграция. Типове, ограничения, индекси и RLS се утвърждават след инвентара. UUID за вътрешни идентификатори, уникален неизменяем публичен каталожен номер, UTC timestamps, locale BG/EN/EL/SR (кодове bg/en/el/sr).

| Група | Таблици и връзки |
|---|---|
| Каталог | categories(parent_id), category_translations(category_id,locale), manufacturers, machines(category_id,manufacturer_id,base_id), machine_translations(machine_id,locale), machine_listings(machine_id,kind) |
| Спецификации | specification_definitions, specification_definition_translations, category_specification_definitions, machine_specifications(machine_id,definition_id); типизирана стойност, единица, източник |
| Медии | media_assets(original_path,hash,mime,size,approval), media_variants(asset_id,kind,transform_version), machine_images(machine_id,asset_id,position,cover), machine_documents, category_images, project_images |
| Фирма | company_info, company_translations, company_contacts, bases, services, service_translations, projects, project_translations, hero_slides, hero_slide_translations, site_settings |
| Наличност | rental_bookings, rental_booking_history, machine_status_history, machine_maintenance, availability_exceptions, sales_records |
| Служители | profiles(auth_user_id), roles, permissions, role_permissions, user_roles, audit_logs |
| Редакции | content_revisions, translation_jobs, publication records; конкретният модел на ревизиите се уточнява |
| Контакти | inquiries, inquiry_history; канал web/phone/manual, машина/услуга, контакт, статус, отговорник |
| Миграция | import_batches, import_sources, import_record_mappings; източник URL, извлечено на, hash, статус, одобрение |

## Инварианти
- Физическа машина ≠ модел ≠ оферта. Не сливаме различни физически единици само по марка/модел; неизвестна идентичност се маркира за проверка.
- Уникалност на (entity_id, locale), каталожен номер и договорени външни ID; FK и контрол на изтриването.
- Отделни измерения: publication (draft/published/archived), operational condition, rental availability, sale lifecycle. Публичен статус се извежда по контекст; продадена машина не се предлага като свободна за нов наем без изрично разрешен бизнес сценарий.
- Активните потвърдени периоди за една машина не се припокриват; PostgreSQL exclusion constraint върху времеви диапазон е кандидат, плюс транзакционни проверки при удължаване. Полуотворени интервали [start,end), край след начало; непотвърдени запитвания не блокират наличност. Изтекла резервация не означава потвърдено връщане.
- Цени: numeric, валута, единица/период, режим на ДДС, вид цена; неизвестното е NULL, не нула.
- Само една основна снимка на машина (при налична галерия); порядък, одобрени варианти, без смесване на идентичности.
- Версиониране за конкурентни редакции, soft delete, ограничена и проверима история. Публикуване и свързани ревизии в транзакция.
- Частните клиентски данни са отделени от публичните проекции. Срокове на съхранение и изтриване се определят с фирмата.

## Следващ проектен резултат
ERD, data dictionary, SQL миграции, seed само със синтетични тестови данни, RLS матрица, тестове на ограниченията и rollback/restore стратегия. Никакви production записи преди staging приемане.

## M09 миграционен snapshot — 2026-12-10

Пакетът M09 е локално проверен и заключен, без production import. Snapshot: 388 legacy listings (163 rental, 225 sales), 18 нормализирани категории, 3 274 уникални изображения, 7 уникални PDF документа, 2 921 първоначални specification records, 36 relational tables и 63 383 relational records. Физическите идентичности, реалната наличност и publication approvals остават нерешени/непотвърдени; каталогът не трябва да превръща тези данни в автоматични публични твърдения.

Checkpoint: `STAIGER_BG_M09_FINAL_LOCKED_20261210_064722.zip`, SHA-256 `3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d`. M00–M09 FINAL LOCKED; production Supabase import няма.

## PHASE 04 финализирана приложна схема — 2026-12-10

Моделът и типовете са реализирани като `supabase/migrations/20261210000100_phase04_core.sql`. `public` съдържа 30 приложни таблици, `private` — 8 таблици за профили/роли, audit, revisions, translations и import provenance. Валидирани са hierarchy-cycle, типове спецификации, локали, уникални физически identity при потвърждение, едновременен rental/sale listing, `numeric(14,2)` цени и GiST защита от припокриващи се активни резервации. Описанието на таблиците, RLS и ограниченията е в `docs/database/PHASE_04_ARCHITECTURE_BG.md`.
