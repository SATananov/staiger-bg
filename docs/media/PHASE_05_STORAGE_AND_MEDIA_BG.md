# PHASE 05 — Storage и управление на медии

**Статус:** изолирана реализация; миграцията не е изпълнявана и няма връзка с remote Supabase. Няма качени наследени медии.

## Архитектура и граници

PHASE 04 остава непроменена. `media_assets` продължава да бъде registry за оригинали и производни; PHASE 05 добавя bucket, оригинално име, ориентирани размери, processing state, вариант, provenance, soft-delete и `updated_at`. `machine_media` и `category_media` получават локализирани alt/caption полета, ред и soft-delete. Новите `company_media` и `project_media` добавят връзки към одобрените фирмени и проектни assets. Галерията сочи към asset оригинала; WebP производните са отделни записи, свързани чрез `original_asset_id`. Една и съща machine asset може да се използва през наемна и продажбена обява, защото връзката е с машината, не с обявата.

## Buckets

Всички buckets са `public=false`. Bucket-ът сам по себе си не прави обекта достъпен; server-only retrieval проверява одобрена derivative и entity publication, след което издава URL със срок 180 секунди (никога над 300 секунди).

| Bucket | Съдържание | Лимит | MIME |
|---|---|---:|---|
| `machine-images` | Основни и миниатюрни derivatives | 20 MiB | JPEG, PNG, WebP |
| `machine-documents` | Технически PDF | 25 MiB | PDF |
| `category-images` | Категорийни derivatives | 12 MiB | JPEG, PNG, WebP |
| `company-assets` | Фирмени изображения | 10 MiB | JPEG, PNG, WebP |
| `project-images` | Проектни derivatives | 20 MiB | JPEG, PNG, WebP |
| `media-originals` | Неизменяеми image sources | 25 MiB | JPEG, PNG, WebP, PDF |
| `private-documents` | Поверителни PDF документи | 25 MiB | PDF |

Изображенията с тип `image`, `category`, `company` или `project` се пазят в `media-originals`, после получават derivatives в съответния bucket. Machine PDF е в `machine-documents`; поверителен документ е само в `private-documents`. Browser clients не качват, презаписват, изтриват или подписват обекти. Storage RLS разрешава директно четене на регистрирани обекти само за admin/owner; `private-documents` изисква owner. Изрично restrictive deny политики блокират директни browser write операции. Storage server adapter иска service-role capability през server-only интерфейс; тази фаза не включва ключове, Auth onboarding, endpoint или frontend upload UI.

## Идентичност и произход

Object key е детерминистично структуриран от доверен UUID на entity, UUID на media и SHA-256 съдържанието; derivative добавя отделен UUID и име на варианта. Filename не е част от ключа. Оригиналното име остава metadata и валидаторът отхвърля path separators, контролни знаци и неподдържано разширение. Source provenance се подава само от server-side caller. Registry запазва действителен MIME, SHA-256, byte size, ориентирани пикселни размери, variant, parent source, processing и publication/review полета. Измененията на `media_assets` се записват от съществуващия PHASE 04 audit trigger; новите relation таблици са под RLS и няма browser write grant.

Преди реална обработка M09 FINAL LOCKED е проверен по ZIP SHA-256 `3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d`. Вътрешният M06.8 media contract съдържа 3 481 references (3 472 image, 9 document), 3 281 unique files (3 274 image, 7 PDF); Storage upload manifest има 3 281 реда, `uploads_performed=0`, всички `not_uploaded`, без public URLs. Следователно Phase 05 не наследява извършено качване. Съхраняваме идентификаторите, content digest и source provenance при бъдещ import, но новите object keys са обектно-идентификационни, не legacy `m09/` storage paths.

## Проверка и обработка

`sharp` е директна, заключена зависимост (съществуваше в lockfile и инсталиран Next dependency graph). Валидаторът проверява signature, декодируемост, MIME/разширение, byte лимити, 40 MP лимит, максимална страна 20 000 px, статичност и ограничен набор от формати. SVG, GIF, TIFF, AVIF и HEIC са отказани. HEIC е отложен; в текущия installable runtime няма утвърдена HEIC декодираща зависимост. Не се твърди malware/antivirus сканиране.

Изображенията се auto-orient по EXIF и се fit-ват без cropping/stretch в 1600×1200 и 400×300 WebP. Оригиналните bytes се пазят точно. WebP обработката премахва ненужните EXIF/IPTC/XMP данни. Alpha се запазва; светлостоманеният 4:3 фон се композира само при непрозрачни изображения или след изрично разрешено прозрачно machine cutout третиране. Няма автоматично background removal и няма AI промяна на машини.

PDF е разрешен за документи, но валидаторът приема само минималния uncompressed PDF subset, който може да провери без структурен parser; compressed/stream PDF е отказан, защото active content може да е скрит в stream. Това е нарочно fail-closed ограничение; преди широк внос на технически сканове е необходим утвърден PDF parser/sanitizer и допълнителни fixture тестове. Все още не се претендира за AV сканиране.

## Watermark, галерии и публикация

Watermark-ът използва съществуващия `/images/brand/watermark.svg` само като presentation overlay: горе вдясно, 16% opacity и до 12% ширина; UI трябва да пази важните детайли. Не се записва в pixel bytes. Каталожен preview може да показва overlay; пълната оригинална галерия и PDF downloads не получават watermark от processing service. Няма публичен object URL; signed URL е временен и сочи единствено към WebP derivative.

Machine/category/project/company галериите пазят стабилен ред, основно изображение, локализирани alt/captions и soft-delete. Main-image update е atomic contract на repository adapter. Replacement е нов source ID/ключ; старият asset остава възстановим до отделно проверен cleanup. Нищо не се публикува автоматично. Публикацията изисква `review_status='approved'`, `processing_status='ready'`, `is_public_approved=true` и публикуван entity. `private.approved_media_variants` е само за trusted server role и не излага internal object key през PostgREST.

## Последователност и възстановяване

1. Server-side validation и hash преди Storage write.
2. Immutable source object `upsert=false`.
3. Metadata registry row; ако тя се провали — опит за compensating delete само на новия object.
4. Производни и отделни derivative rows в `review`; source остава при проблем.
5. Ръчен преглед и изрично approval.

Обектното хранилище и PostgreSQL не споделят транзакция. При derivative/metadata failure source се запазва, статусът се маркира `failed`, а retry/reconcile е изричен. Cleanup грешка оставя сигнализиран orphan за ръчно преглеждане; няма периодичен destructive cleanup, автоматично презаписване или автоматично изтриване на непотвърдени обекти. Auth actor binding и administrative retry интерфейс се реализират в PHASE 06.

## Проверки и действително изпълнение

Изолираната synthetic suite: **10/10 PASS**. Тя упражнява валиден JPEG/PNG/WebP и консервативен PDF; corrupt/mismatched формат, размер, пиксели и опасно име; EXIF ориентация; точни derivative dimensions; alpha; оригинални bytes/hash/provenance; UUID object paths; непубликуван статус; gallery locale/order; controlled signed URL и компенсиращи failure cases. `npm run test:phase05` е локален service/in-memory Storage test, не тест на Supabase Storage API.

SQL acceptance е изпълнен върху локален PostgreSQL 17 контейнер без мрежа с минимални Auth/Storage schema stubs. Phase 04 (за миграционен контекст), новата Phase 05 миграция и transactional `phase05_storage_media.sql` минаха. Тестът потвърди 7 private buckets, 8 restrictive Storage guards, metadata constraints, анонимен/непознат достъп, admin read само на регистрирани несекретни обекти, owner-only private document read и отказ на browser upload/replace/delete. Истински Supabase local runtime не е конфигуриран в тази Git archive работна папка (няма Supabase CLI/linked runtime metadata). Тестът не доказва Storage API, подписване/изтичане на signed URL, Auth gateway claims или PostgREST; това се изпълнява преди DEV deployment. Remote DEV не се ползва.

Website checks: отчетени са отделно в `PHASE_05_REPORT_BG.md`. M09 mapping/data и Phase04 acceptance не се повтарят.

## Storage budget

Текущата официална Supabase pricing страница показва Free включени 1 GB file storage и Pro 100 GB, след което $0.0213/GB месечно ([Supabase pricing](https://supabase.com/pricing), проверено 2026-12-10). За 3 274 изображения сценарните оценки, без качване, са:

| Сценарий | Оригинал | Main WebP | Thumbnail WebP | PDF резерв | Общо |
|---|---:|---:|---:|---:|---:|
| Нисък | 1.5 MB × asset | 0.30 MB | 0.05 MB | 7 × 1 MB | ~6.1 GB |
| Базов | 3 MB × asset | 0.65 MB | 0.08 MB | 7 × 3 MB | ~12.3 GB |
| Висок | 8 MB × asset | 1.20 MB | 0.15 MB | 7 × 10 MB | ~30.7 GB |

Размерите на legacy оригиналите/производните не бяха измервани и този бюджет е планиране, не точна прогноза. Дори ниският сценарий надхвърля Free 1 GB; преди import е нужен пробен sample, реално измерване на compression и одобрение на план/квота. Повтарящите се съхранени asset копия са избегнати чрез media-level relationships, но bytes не се deduplicate автоматично.

## Deploy към Supabase DEV

1. PHASE 06 да добави Auth/MFA и ограничен server upload adapter; не expose service-role secret през `NEXT_PUBLIC_*` или browser bundle.
2. Проверете project/branch и миграционния checksum; backup и dry-run според operational policy.
3. На локален Supabase stack изпълнете PHASE 04, после `20261210000200_phase05_storage_media.sql`; изпълнете SQL RLS acceptance.
4. Потвърдете всички 7 buckets са private, MIME/size limits, bucket reads, анонимен и editor отказ, signed URL срок, Service Role-only upload и отказ за private document на невластен actor.
5. Едва след одобрение на изчисления storage budget използвайте synthetic пилотен upload в DEV. M10 обработва/импортира legacy медии отделно и с явна проверка.

Apply script в този delta поставя само файлове и НЕ изпълнява SQL, не създава bucket и не качва файл. Rollback връща само source file changes; вече приложена SQL миграция и Storage обекти се променят отделно по migration rollback plan, който тук не е предоставен/изпълнен.
