# PHASE 04 — приложна PostgreSQL архитектура

**Състояние:** реализирано в delta пакета, миграцията е изпитана на PostgreSQL 16 с изолирани синтетични данни. Не е приложена към оригиналния сайт и не е проверена срещу реален Supabase проект.

## Граници и миграции

Миграцията `supabase/migrations/20261210000100_phase04_core.sql` създава приложния модел в `public` и непубличната зона `private`. Supabase Auth е източникът на идентичност чрез `auth.uid()`. Само `public` е изложена в конфигурационния пример; `private` не се излага през API. Файлът `config.toml` изключва публична регистрация и seed данни. Миграциите се изпълняват отделно и изрично от файловия Apply.

## Таблици

| Схема | Таблици |
|---|---|
| `public` (30) | `categories`, `category_translations`, `manufacturers`, `specification_definitions`, `specification_definition_translations`, `machines`, `machine_translations`, `listings`, `listing_translations`, `machine_specifications`, `rental_reservations`, `maintenance_events`, `availability_exceptions`, `sales_records`, `media_assets`, `machine_media`, `listing_documents`, `category_media`, `company_profile`, `company_translations`, `company_contacts`, `services`, `service_translations`, `projects`, `project_translations`, `hero_slides`, `hero_slide_translations`, `seo_metadata`, `site_settings`, `inquiries` |
| `private` (8) | `profiles`, `user_roles`, `audit_events`, `content_revisions`, `translation_jobs`, `import_batches`, `import_record_provenance`, `machine_status_history` |

## ER модел

```mermaid
erDiagram
  CATEGORIES ||--o{ CATEGORIES : parent
  CATEGORIES ||--o{ MACHINES : classifies
  MANUFACTURERS ||--o{ MACHINES : makes
  MACHINES ||--o{ LISTINGS : offered_as
  MACHINES ||--o{ MACHINE_TRANSLATIONS : localized
  LISTINGS ||--o{ LISTING_TRANSLATIONS : localized
  CATEGORIES ||--o{ SPECIFICATION_DEFINITIONS : defines
  MACHINES ||--o{ MACHINE_SPECIFICATIONS : measures
  LISTINGS ||--o{ RENTAL_RESERVATIONS : reserves
  MACHINES ||--o{ MACHINE_MEDIA : pictured
  MEDIA_ASSETS ||--o{ MACHINE_MEDIA : attached
  IMPORT_BATCHES ||--o{ IMPORT_RECORD_PROVENANCE : retains
```

Една машина има най-много една оферта от всеки тип по `UNIQUE(machine_id,kind)`, така че наем и продажба са независими. M09 provisional identities не създават потвърдени машини автоматично.

## Състояния, ограничения и индекси

- Машинно състояние, състояние на наем, продажба, преглед и публикация са отделни enum/state полета. `unknown` не означава налична.
- Резервациите използват полуотворен `daterange [начало,край)` и GiST exclusion constraint върху офертата и периода за `confirmed`/`active`. Известна дата на очаквано връщане не променя статуса автоматично.
- Цена е `numeric(14,2)`, никога float; режимът `on_request` не допуска сума. Историческите цени от M09 остават provenance, не текущи цени.
- Номерът на каталог и локалът са уникални по съответния обект; потвърдена сериен номер/производител е частично уникален. FK използват `RESTRICT`, за да запазят историята.
- Само една основна снимка на машина чрез частичен уникален индекс. Изображенията и документите са метаданни; Storage, качване и производни са PHASE 05.
- Проверка за цикъл в дървото категории; типът на спецификацията съвпада с типизирана колона; индексите са върху публични оферти, периоди, media SHA, import и audit ключове.

## Авторизация

Всички изложени приложни таблици имат RLS. `anon` може само да чете записи със статус `published` и преглед `approved`, или публично одобрени медии/контакти. Няма анонимен `INSERT/UPDATE/DELETE`; запитванията нямат публичен път за запис и остават изключени до PHASE 11.

`editor` редактира черново съдържание и не може да публикува, задава цена/наличност или управлява запитвания/роли. `admin` редактира и публикува каталог/цени/наличности, но не управлява роли. `owner` управлява роли чрез `private.assign_app_role` и `private.revoke_app_role`; извикванията се проверяват server-side и се записват в `private.audit_events`. Таблиците в `private` нямат директни права за API потребителите; историята се записва от защитени trigger функции.

Първоначалното създаване на първия owner и MFA остават контролирана конфигурация на реалната Supabase инсталация. Схемата сама по себе си не реализира UI за служители.

## M09 съвместимост

`supabase/mappings/M09_SOURCE_TO_APP_MAPPING.json` пази пълния M09 field projection и conversion contract за 36 таблици, удостоверен спрямо SHA на checkpoint, DDL и `FIELD_TO_COLUMN_MAPPING.json`. Има 35 JSONL набора с 63 383 общи реда; `machines.jsonl` съществува с нула реда, а `machines` е derived relational entity от listings и provisional identity. Всеки бъдещ ред първо се запазва в `private.import_record_provenance`; M09 не се импортира от тази фаза. Категории, спецификации, media и преводи изискват проверки преди преместване към приложните таблици. Не се публикува и не се слива физическа идентичност автоматично.

## Проверки и ограничения

Реалните SQL файлове бяха изпълнени върху чист PostgreSQL 16 контейнер без мрежа с Supabase Auth role/function stub. Измерено: 30 public таблици, 8 private таблици, 88 RLS политики, 74 индекса и 128 constraints. Synthetic acceptance покрива създаване на schema, unique/FK/check/cycle/type/locale правила, rental+sale за машина, unknown availability, конфликт на периоди, public RLS, PII/provenance отказ, editor/admin права, защита от role escalation и audit/status history. Това не е пълна Supabase acceptance: Auth claims, PostgREST view/API поведение, Supabase CLI и Storage се потвърждават в отделна staging Supabase среда преди Phase 05/06.

Уеб приложението продължава да използва съществуващите demo services. Не е добавен Supabase SDK, URL, ключ или live query.

## Следващи отделни фази

PHASE 05 storage policy, media processing и gallery foundation са описани в [PHASE 05 Storage & Media](../media/PHASE_05_STORAGE_AND_MEDIA_BG.md) и се доставят като нова migration `20261210000200_phase05_storage_media.sql`; Phase 04 migration остава byte-identical. Тази изолирана доставка не изпълнява migration или upload и няма remote Supabase acceptance. PHASE 06: Auth/MFA/служебен onboarding и потвърждение на role matrix. PHASE 07–11: UI, CRUD и телефонни/уеб запитвания. PHASE 12: dry-run и отделно одобрен импорт. Няма production база, превод или legacy upload в Phase 05.
