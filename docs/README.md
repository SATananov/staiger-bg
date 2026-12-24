# Индекс на документацията

## Започни оттук

- [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md) — основни части на приложението.
- [`ROUTING.md`](ROUTING.md) — маршрути и локали.
- [`FEATURE_FLAGS.md`](FEATURE_FLAGS.md) — feature настройки.
- [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md) — известни ограничения и отворени въпроси.

## Продукт и интерфейс

- [`FUNCTIONAL_REQUIREMENTS.md`](FUNCTIONAL_REQUIREMENTS.md) — продуктови изисквания.
- [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) — визуални правила и компоненти.
- [`ASSET_REQUIREMENTS.md`](ASSET_REQUIREMENTS.md) — изисквания към изображенията и assets.
- [`VISUAL_MEDIA_STANDARD.md`](VISUAL_MEDIA_STANDARD.md) — стандарт за визуалните материали.

## Сигурност и база данни

- [`SECURITY_REQUIREMENTS.md`](SECURITY_REQUIREMENTS.md) — изисквания за достъп и сигурност.
- [`DATABASE_BLUEPRINT.md`](DATABASE_BLUEPRINT.md) — схема и принципи на базата.
- [`MIGRATION_STRATEGY.md`](MIGRATION_STRATEGY.md) — работа с миграциите.
- [`database/`](database/) — database дизайн и материали.
- [`database-review/`](database-review/) — review, acceptance и SQL проверки по конкретни версии.

Миграциите, които се изпълняват, са в [`../supabase/migrations`](../supabase/migrations). Review SQL файловете и acceptance описите са справочни и може да са свързани с конкретен checkpoint.

## Медии

- [`media/`](media/) — редакционни правила и материали за медии.

## История и checkpoint-и

Файловете `PHASE_*`, `M12_*` и други датирани checkpoint-и документират решения или проверки за определен момент. Те са полезни за историята, но не винаги описват текущата реализация. При разминаване сравни датата с кода, миграциите и тестовете в съответния branch.

## Къде са тестовете

Основните изпълними тестове са в [`../tests`](../tests), групирани в `pc`, `phase05`, `phase06`, `phase07`, `phase08` и `phase12`. Скриптовете за проверки са в [`../scripts`](../scripts). Наличните npm команди са описани в кореновия [`README.md`](../README.md).
