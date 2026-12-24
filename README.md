# STAIGER BG

Уебсайтът и административната система на STAIGER BG. Проектът използва Next.js App Router, React, TypeScript и Supabase. Публичната част е фокусирана върху наеми и включва продажби, сервиз, мобилен сервиз, специализиран транспорт и проекти. Администрацията управлява каталога, клиентските заявки, офертите, документите и екипа.

Публичните страници поддържат български, английски, гръцки и сръбски (`/bg`, `/en`, `/el`, `/sr`).

## Стартиране локално

Необходими са Node.js и npm.

Изпълни от корена на репозиторията:

```powershell
npm ci
if (-not (Test-Path .env.local)) { Copy-Item config/phase06.env.example .env.local }
```

Попълни стойностите в `.env.local` от разрешения си Supabase проект и локалната конфигурация. Не споделяй и не commit-вай `.env.local`. `SUPABASE_SERVICE_ROLE_KEY` е само за сървъра и никога не трябва да има префикс `NEXT_PUBLIC_`.

Стартирай сайта:

```powershell
npm run dev
```

Отвори [http://localhost:3000/bg](http://localhost:3000/bg). За другите езици използвай `/en`, `/el` или `/sr`.

## Полезни команди

| Команда | Предназначение |
| --- | --- |
| `npm run dev` | Локален dev сървър |
| `npm run lint` | ESLint проверки |
| `npm run typecheck` | TypeScript проверки |
| `npm run build` | Production build |
| `npm run check:i18n` | Проверка на преводите |
| `npm run check:routes` | Проверка на публичните маршрути |
| `npm run check:phase04-mapping` | Проверка на legacy catalog mapping |
| `npm run test:phase05` | Media тестове |
| `npm run test:phase06` | Auth и authorization тестове |
| `npm run test:phase07` | Admin foundation тестове |
| `npm run test:phase08` | Admin, database и acceptance тестове |

## Карта на проекта

| Папка | Какво ще намериш |
| --- | --- |
| `src/app/[locale]` | Публичните страници по език |
| `src/app/admin` | Вход, администрация и работни пространства |
| `src/app/api` | Route handlers и API endpoints |
| `src/components` | Споделени и визуални React компоненти |
| `src/config` | Езици, бранд и настройки на сайта |
| `src/data` и `src/types` | Каталожни данни и TypeScript типове |
| `src/lib` | Общи помощни функции, права, сигурност и Supabase клиенти |
| `src/services` | Логика за каталог, заявки, наличности, медии и интеграции |
| `public` | Лого, икони, изображения и публични документи |
| `supabase/migrations` | Подредени по timestamp SQL миграции |
| `supabase/templates` и `supabase/tests` | Имейл шаблони и database тестове |
| `tests` | Тестове, групирани по продуктова област и фаза |
| `scripts` | Проверки и локални помощни инструменти |
| `docs` | Архитектура, продуктови правила, database документация и checkpoint-и |

За по-бърза ориентация отвори [`docs/README.md`](docs/README.md).

## Supabase миграции

Миграциите са в `supabase/migrations` и се изпълняват по timestamp. Не променяй вече приложена миграция; за промяна създай нов файл с нов timestamp. Преди изпълнение провери миграцията, целевия проект и текущото състояние на базата.

## Работа с документацията

`docs/README.md` е индексът към основните документи. Файловете `PHASE_*` и checkpoint-ите описват конкретни исторически етапи; проверявай датата и свързаната версия, преди да ги използваш като описание на текущото поведение.
