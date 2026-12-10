# Security Requirements v1.0

- SEC-01: deny by default; публично четене само на публикувани полета. Изрично тестване като anonymous, editor, administrator, owner.
- SEC-02: няма публична регистрация; покани, отнемане на достъп, MFA за привилегировани операции, контрол на сесиите. /admin не е тайна и скриването на линка не е защита.
- SEC-03: редактор създава/редактира чернови и качва файлове; администратор публикува, редактира цена и наличност; собственик управлява служители и роли. Окончателна матрица след потвърждение.
- SEC-04: RLS за всички изложени таблици и Storage; частни оригинали/чернови и документи; публични само одобрени производни; проверка и на директни URL, подписани URL с ограничен срок при нужда.
- SEC-05: сървърна проверка на права и входни данни; защита срещу IDOR, XSS, CSRF при приложимост, SQL injection, злоупотреба с upload и SSRF при импорт. Ограничения на размер, MIME и реален файлов формат; опасни PDF/файлове в карантина до проверка; без произволен SVG/HTML от потребители.
- SEC-06: ключове само в защитени environment secrets; никакви пароли, .env, service-role, лични данни или необработени архиви в Git. Разделение staging/production.
- SEC-07: запитвания без клиентски акаунт; rate limit, антиспам, минимални контактни данни, без публично SELECT; служебни известия без излишни лични данни. Политика за поверителност и срокове след съгласуване.
- SEC-08: audit на промени в роли, публикации, цена, статус, медии; без чувствителни payload-и в логове; ограничен достъп и защита от редактиране от обикновени служители.
- SEC-09: HTTPS, security headers, dependency audit, проверка на конфигурация и негативни тестове. Нулеви нерешени критични/високи рискове преди production.
- SEC-10: резервни копия на база и Storage, криптиран достъп, документирано тестово възстановяване; RPO/RTO и периодичност се съгласуват с фирмата.
- SEC-11: migration importer само публични разрешени URL; ниска честота, без обход на защити, без cookies/пароли на външния администратор; валидиране на redirect-и и файлове.

## Phase 02.5 release safety

Изолираният UI пакет не съдържа `.env*`, credentials или tokens; Apply/Rollback действат само по манифестирани относителни пътища, проверяват branch/HEAD и SHA-256, отказват reparse points по целевия път и пазят предишните байтове. Няма автоматичен commit, push, deploy, auth, Supabase връзка или production import.

M00–M09 FINAL LOCKED към 2026-12-10. M09 checkpoint `STAIGER_BG_M09_FINAL_LOCKED_20261210_064722.zip`, SHA-256 `3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d`; не е импортиран в production Supabase.

## PHASE 06 isolated authentication controls

- Public sign-up remains disabled (`supabase/config.toml` local setting) and must separately be disabled in remote DEV/production dashboard.
- Active staff permissions are DB roles in `private.user_roles`; untrusted Auth metadata never supplies a role. `private.has_role` additionally requires JWT `aal2`, enforcing MFA for Phase 04/05 RLS operations.
- Invitation, role grant/revoke and suspension are owner-only AAL2 RPC operations; all owner functions deny by default and protect the final active owner. Auth invitation dispatch is server-only and only becomes activatable after delivery state is recorded.
- Server pages, actions and route handlers validate `auth.getUser()`, active DB roles and AAL2. Proxy/session cookies are not authorization. Private API responses use `no-store`.
- Service-role and publishable credentials have separate server/client boundaries. No tokens, MFA secrets or invite/recovery hashes are logged.
- Private Storage remains private; only published approved derivatives are publicly signed. Confidential PDFs are restricted to owner. Signed URLs last 180 seconds by default (hard limit 300 seconds).
- Actual Supabase Auth/MFA/Storage acceptance is deferred to controlled DEV; no remote connection was made during implementation.

## PHASE 04 DB authorization foundation — 2026-12-10

Всички приложни таблици имат RLS. Анонимният достъп е само SELECT за одобрено публикувано съдържание; няма анонимни записи или достъп до inquiries/private provenance. Editor редактира чернови, без publish/цени/наличности/роли; Admin управлява публикуване и търговски статуси; Owner единствен управлява роли чрез защитени функции. Private audit/status history се записва server-side. Synthetic PostgreSQL тестовете са PASS; реални Supabase claims/MFA/PostgREST/Storage проверки остават задължителни преди продукционна конфигурация.
