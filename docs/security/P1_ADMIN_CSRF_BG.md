# P1 — CSRF на административните API маршрути

## Обхват и решение

Общият guard се изпълнява преди работата на всеки административен mutation handler. Оттегленият legacy/import връща 410 и не променя данни. GET маршрутите не са променяни.
Разрешени са точният origin от NEXT_PUBLIC_SITE_URL и изрично изброени HTTPS origins в STAIGER_ADMIN_ALLOWED_ORIGINS. Host трябва да съвпада с origin. Forwarded headers не се използват за доверие. В development се допускат loopback origins. Изрично конфигуриран HTTP loopback origin се допуска и при локален production-mode тест. При липсваща production конфигурация проверката отказва достъп.
Съществуващата авторизация остава в handlers. requireRequestAccess проверява сесията, служителските роли, разрешението и AAL2. Photo intake има допълнителни проверки за photoOffice и machine permissions. Locale променя само preference cookie.
Supabase SSR cookies са SameSite=Lax и Secure в production. httpOnly е false в текущата SSR конфигурация и не е променян. Това оставя риск при XSS.

## Инвентар преди промяната

Маршрут | Методи | Предишна Origin проверка | Авторизация
---|---|---|---
/api/admin/activity/touch | POST | existing | requireRequestAccess
/api/admin/documents | POST | existing | requireRequestAccess
/api/admin/documents/[versionId]/extract | POST | absent | requireRequestAccess
/api/admin/intelligence/[runId]/cancel | POST | absent | requireRequestAccess
/api/admin/intelligence/[runId]/candidates | POST | absent | requireRequestAccess
/api/admin/intelligence/[runId]/process | POST | absent | requireRequestAccess
/api/admin/intelligence/candidates/[candidateId]/apply | POST | absent | requireRequestAccess
/api/admin/intelligence/candidates/[candidateId]/review | POST | absent | requireRequestAccess
/api/admin/intelligence/reconcile | POST | absent | requireRequestAccess
/api/admin/legacy/import | POST | absent | 410 retired
/api/admin/locale | POST | existing | preference cookie only
/api/admin/machines/[machineId]/documents | POST | existing | requireRequestAccess
/api/admin/media-studio/preview | POST | existing | requireRequestAccess
/api/admin/media-studio/save | POST | existing | requireRequestAccess
/api/admin/media-studio/studio-preview | POST | existing | requireRequestAccess
/api/admin/media/upload | POST | existing | requireRequestAccess
/api/admin/photo-intake | POST | existing | getStaffAccess + route checks
/api/admin/photo-intake/complete | POST | existing | getStaffAccess + route checks
/api/admin/site-about-photo | POST, PUT | existing | requireRequestAccess
/api/admin/site-branding | POST, PUT | existing | requireRequestAccess
/api/admin/site-hero | POST, PUT | existing | requireRequestAccess
/api/admin/site-image-library | POST, DELETE | existing | requireRequestAccess
/api/admin/site-showcase-photo | POST, PUT | existing | requireRequestAccess

## Проверки

typecheck: 0. lint: 0, 10 предупреждения в несвързани UI файлове. Build: 0 с локални placeholder Supabase адреси.
Шест автоматични теста преминаха. Покриват валиден, чужд, липсващ и malformed Origin, forwarded headers, loopback и наличието на guard във всички активни handlers.
Локален HTTP тест: locale 200 при разрешен Origin и 403 при чужд/липсващ. Reconcile връща 403 при чужд/липсващ и 401 без сесия при разрешен Origin.

## Оставащи рискове

Не е тествана реална удостоверена сесия с production Supabase или Netlify proxy. Проверете в изолирана среда действителния Host и конфигурираните origins, включително preview адреси. Не добавяйте wildcard домейни.
Проверката защитава browser-cookie API под /api/admin. Server Actions разчитат на Next.js origin механизма и собствената си авторизация. Вътрешният worker и webhook използват отделни механизми и са извън тази промяна.
Не са изпълнявани production SQL, commit, push или deploy.
