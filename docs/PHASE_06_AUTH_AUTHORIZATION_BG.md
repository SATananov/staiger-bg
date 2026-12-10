# PHASE 06 — Удостоверяване и авторизация

**Статус:** изолирана реализация. Новата миграция не е изпълнявана. Няма връзка с remote Supabase, реални потребители, покани или качени файлове.

## Граници и зависимости

- Публичните маршрути и четирите езика остават без вход. Няма регистрация на клиенти, линк към администрацията в публичната навигация, количка или плащания.
- Използват се `@supabase/ssr@0.12.7` и `@supabase/supabase-js@2.120.0`, заключени в `package-lock.json`. Browser, request-scoped SSR и service-role клиенти са отделени.
- `proxy.ts` (Next.js 16) само поддържа и обновява cookie сесията чрез `auth.getUser()`. То не е контролът за достъп. Всяка защитена страница, Server Action и Route Handler изпълнява собствена проверка за идентичност, активна роля, разрешение и AAL2.
- Server Component-ът не използва `getSession()` за доверие. Сесията се валидира чрез `auth.getUser()`; ролите идват от база, не от user/app metadata.
- `SUPABASE_SERVICE_ROLE_KEY` се използва само в `server-only` модули за Auth Admin invite и private Storage API. Никога не е `NEXT_PUBLIC_*`, не влиза в browser bundle и не се логва. Този ключ заобикаля RLS, затова всяко извикване е зад server-side guard и ограничен typed API.

## Роли и разрешения

| Роля | Чернови | Публикуване/каталог | Media upload | Служители/роли | Owner-only документи |
|---|---:|---:|---:|---:|---:|
| `owner` | Да | Да | Да | Да | Да |
| `admin` | Да | Да | Да | Не | Не |
| `editor` | Да | Не | Не | Не | Не |
| Auth профил без активна роля | Не | Не | Не | Не | Не |
| Анонимен посетител | Публикувано и одобрено съдържание בלבד | Не | Не | Не | Не |

Всички привилегировани действия изискват TOTP MFA и `aal2`. PHASE 06 заменя тялото на съществуващата `private.has_role`, без да създава конкурентна таблица за роли. Това затяга съществуващите Phase 04/05 RLS политики, които я използват. `phase06_current_staff_roles()` връща единствено собствените активни роли за UX маршрутизиране; това не дава RLS права при `aal1`.

`private.profiles`, `private.user_roles`, `private.audit_events` остават в не-exposed `private` schema и без директни права за API потребители. Новата `private.staff_invitations` също няма direct grants. Public RPC входовете са тесни, с отнето изпълнение за `PUBLIC`/`anon`, и самостоятелно проверяват owner, MFA и текущия actor. Ролята за активиране се взема от реда на поканата, не от клиента. Суспендирането задава `profiles.disabled_at`; RLS отнема правата веднага. Последният активен owner не може да бъде спрян или отнет.

## Вход, покани и възстановяване

- `/admin/login`: имейл и парола чрез `signInWithPassword`. Публичен sign-up API не се използва. Грешките са общи и не потвърждават съществуване на адрес.
- Owner с AAL2 създава покана. Първо се създава състояние `preparing`; Auth Admin изпраща поканата; едва след успешна доставка RPC я маркира `sent`. Непотвърдена доставка не може да бъде активирана.
- `/auth/confirm` допуска само Supabase OTP типове `invite` и `recovery`, проверява token hash и пренасочва единствено към локален `/admin` адрес. `/admin/activate` сверява текущия JWT адрес с потвърдения адрес в `auth.users` и активира само одобрената роля от поканата.
- Поканите изтичат след 7 дни. Owner може да ги отмени. Повторно/невалидно активиране се отказва.
- `/admin/password/forgot` винаги показва еднакъв резултат; `/admin/password/update` изисква валидна recovery сесия и поне 12 знака.
- `/admin/logout` прекратява сесията глобално, когато Supabase е достъпен; при грешка извършва локален sign-out. DB роля/суспендиране остават авторитетни при следваща заявка.

## MFA и сесии

TOTP се настройва чрез `auth.mfa.enroll`, след което кодът се challenge/verify-ва. Самото enrollment не дава AAL2. UI проверява действителния `getAuthenticatorAssuranceLevel()` резултат след кода. Enrollment QR/secret са само краткотрайно състояние в страницата и не се логват. Възстановяването на парола не изключва MFA.

Първият owner се bootstrap-ва отделно: проектният оператор кани/създава доверен адрес в Supabase dashboard при изключен signup; потребителят потвърждава имейла и задава TOTP през `/admin/mfa/bootstrap`; след проверка операторът вписва UUID в ръчно прегледаната транзакция по-долу. Миграцията не съдържа UUID, адрес или парола и не създава owner.

```sql
BEGIN;
-- Замени само след независима проверка на auth.users.id и потвърден адрес.
INSERT INTO private.profiles(user_id) VALUES ('<VERIFIED_AUTH_USER_UUID>'::uuid)
  ON CONFLICT (user_id) DO NOTHING;
INSERT INTO private.user_roles(user_id, role, granted_by)
  VALUES ('<VERIFIED_AUTH_USER_UUID>'::uuid, 'owner', NULL)
  ON CONFLICT (user_id, role) DO NOTHING;
INSERT INTO private.audit_events(actor_id, action, entity_type, entity_id, metadata)
  VALUES (NULL, 'first_owner_bootstrap', 'private.user_roles', '<VERIFIED_AUTH_USER_UUID>'::uuid, '{"role":"owner"}'::jsonb);
COMMIT;
```

При загубен TOTP фактор няма локален recovery-code bypass. Проектен оператор проверява самоличността извън приложението, премахва фактора в Supabase dashboard, отнема сесиите според Auth tooling и изисква ново записване/проверка. Access JWT може да остане валиден до изтичането си; DB `disabled_at`/role helper блокира привилегиите при всяка RLS операция, независимо от сесийното обновяване.

## Административни маршрути и кеш

`/admin` е служебна зона без публична навигационна връзка. Protected pages/actions independently call `getUser`, `phase06_current_staff_roles`, assurance-level API and permission checks. API отговаря с 401/403/503 при липса на доказателство. Пътят за `next` допуска само локални `/admin` маршрути. Protected pages и JSON responses са динамични, `Cache-Control: private, no-store`, `Vary: Cookie`. Next 16 `proxy.ts` обновява сесията; той не се счита за security boundary.

## SQL authorization

Само `20261210000300_phase06_auth_authorization.sql` е нова миграция. Тя не променя приложените Phase 04/05 файлове и не прави ALTER/ownership промени върху managed `storage.objects`. Новите функции са с фиксиран `search_path`, отнет public/anon execute и точни authenticated grants. При съмнение се отказва.

Въвеждат се: self-only role projection; owner-only покана/спиране/роля функции; покана с explicit `preparing → sent → accepted/cancelled`; owner-only листинг на служители и чакащи покани; transactional machine main image избор; проверки за публично одобрени производни и owner-only PDF. `listing_documents` получава restrictive guard, за да останат private-document връзките скрити от по-стари permissive staff policies.

Аудитът съдържа actor, действие, обект/UUID и роля; не съдържа пароли, JWT/refresh token, invite/recovery hash или TOTP secret. Съществуващите PHASE 04 row triggers продължават да записват промени по роли и медии.

## Storage API и ограничения

`src/services/media/supabase-adapter.ts` адаптира съществуващия Phase 05 договор. `ingestMedia` валидира bytes/signature, размер и processing, съхранява оригиналните bytes с `upsert=false`, записва registry и WebP производни, и връща медията в review. Request-scoped client записва метаданните през RLS; отделен server-only service client извършва само Storage put/remove/sign. Компенсиращото изтриване сочи само към уникалния UUID object key.

`POST /api/admin/media/upload` приема allowlist entity/file form, UUID entity ID, same-origin POST, admin/owner AAL2. PDF private документите изискват owner. Операцията не позволява произволен bucket/key, replacement, delete, SVG, bucket public-изация или публикация. Upload/association failure не публикува файл; обект в review се пази за reconciliation.

`GET /api/media/:assetId` подписва само approved `ready` WebP derivative, свързан с публикувана и одобрена entity. `GET /api/admin/media/:assetId/document` проверява AAL2 и роля; private PDF е само за owner. URL валидира до 300 секунди и по подразбиране е 180 секунди; вече издаден URL остава използваем до изтичане, независимо от logout/role revocation. Route-овете са `no-store`.

Остават ограниченията на PHASE 05: HEIC/GIF не се приемат; PDF валидирането е консервативно и отказва потоци, докато няма одобрен parser/sanitizer; няма malware scanning. Не се обработва/качва пълната legacy колекция. Няма пълен media administration UI.

## Конфигурация и DEV deployment

Примерът без тайни е `config/phase06.env.example`. Runtime secrets се добавят в deployment secret manager:

- `NEXT_PUBLIC_SITE_URL`: точният HTTPS origin на приложението (localhost е само за локална разработка).
- `NEXT_PUBLIC_SUPABASE_URL` и `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: публична Supabase връзка.
- `SUPABASE_SERVICE_ROLE_KEY`: само server-side secret, отделно за DEV/production.

`supabase/config.toml` със `auth.enable_signup = false` влияе на local CLI средата, но не управлява remote Auth настройките. За DEV отделно проверете Dashboard: Disable signups, разрешени TOTP фактори, точни Site URL/redirect allow-list за `/auth/confirm`, имейл templates с invite/recovery confirmation flow, SMTP/rate-limit/quota настройки и environment separation. Не включвайте public signup. Не изпращайте credentials по чат/логове.

Контролиран DEV acceptance след одобрение:

1. Потвърдете project ref и backup; прегледайте checksum и diff на новата миграция. Не използвайте standalone Auth/Storage stubs върху managed Auth/Storage.
2. Прилагайте само новата migration в изолирания DEV branch след DBA review; проверете private schema exposure, grants и нулеви public buckets.
3. Със synthetic email-и проверете invited editor/admin/owner, non-staff, suspended user, expired invite, password recovery, MFA enrollment + challenge, AAL1 отказ/AAL2 успех, last-owner safeguards, logout и role revocation.
4. С малки JPEG/PNG/WebP и ограничен валиден PDF проверете immutable source hash, WebP derivative, private bucket, RLS откази, owner-only private document и signed URL expiration. Опитайте upload/overwrite/delete като anon/editor; очаква се отказ.
5. Проверете audit събитията и логовете за липса на пароли/tokens/secrets. Почистете само тестовите Auth профили/обекти след evidence и изричен преглед.

Изолираната реализация не се свързва с `staiger-bg-dev`, не изпълнява migration, не създава акаунт, не изпраща покана и не качва файл.

## Действително проверено и отложено

Изолираните Node тестове проверяват permission matrix, redirect allow-list, MFA-boundary SQL contracts, disabled signup config и server-only upload/signing invariants. Phase 05 media tests остават част от regression. ESLint, TypeScript, build, i18n, routes, mapping и rendered-page regression се отчитат в package evidence.

Текущата среда няма Supabase CLI/local Auth/PostgREST/Storage stack и Docker API е недостъпен без отделна elevation. Следователно няма реални Auth, MFA, PostgREST, Storage API, signed URL expiry или browser-login acceptance. Тези проверки са задължителни в отделен DEV cloud acceptance преди deploy. Mock/static test не се представя за реален Supabase тест.

Официални технически препратки:

- [Supabase SSR client creation](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
- [Supabase TOTP MFA](https://supabase.com/docs/guides/auth/auth-mfa/totp)
- [Supabase Storage signed upload](https://supabase.com/docs/guides/storage/uploads/standard-uploads)
- [Supabase Storage permissions](https://supabase.com/docs/guides/storage/security/permissions)
- [Next.js 16 Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)
