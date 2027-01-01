import { hasPermission, type AdminPermission, type StaffRole } from "./permissions.ts";

export type AdminNavItem = {
  label: string;
  href: string;
  permission?: AdminPermission;
  ownerOnly?: boolean;
};

export type AdminNavGroup = { label: string; items: readonly AdminNavItem[]; searchItems?: readonly AdminNavItem[] };

export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  { label: "Табло", items: [{ label: "Табло", href: "/admin", permission: "admin:read" }] },
  { label: "Оперативни запитвания", items: [
    { label: "Заявки за наем", href: "/admin/workspace/rental-requests", permission: "customers:manage" },
    { label: "Наличност и календар", href: "/admin/workspace/availability", permission: "customers:manage" },
    { label: "Сервизни заявки", href: "/admin/workspace/services/requests", permission: "customers:manage" },
    { label: "Клиентски запитвания", href: "/admin/workspace/inquiries", permission: "customers:manage" },
  ] },
  { label: "Машини", items: [
    { label: "Под наем", href: "/admin/workspace/rentals", permission: "admin:read" },
    { label: "Всички машини", href: "/admin/workspace/machines", permission: "admin:read" },
    { label: "Галерии на машините", href: "/admin/workspace/machine-photos", permission: "content:draft" },
    { label: "Предложения за снимки", href: "/admin/workspace/photo-intake", permission: "presence:touch" },
    { label: "Продажба", href: "/admin/workspace/sales", permission: "admin:read" },
    { label: "Чернови", href: "/admin/workspace/machine-drafts", permission: "content:draft" },
    { label: "Категории и спецификации", href: "/admin/workspace/categories", permission: "admin:read" },
  ] },
  { label: "Бизнес дейности", items: [
    { label: "Клиентски оферти и договори", href: "/admin/workspace/client-quotes", permission: "customers:manage" },
    { label: "Клиенти", href: "/admin/workspace/customers", permission: "customers:manage" },
    { label: "Сервиз", href: "/admin/workspace/services", permission: "admin:read" },
    { label: "Имейл център", href: "/admin/workspace/email-center", permission: "customers:manage" },
    { label: "Транспорт", href: "/admin/workspace/transport", permission: "admin:read" },
    { label: "Проекти", href: "/admin/workspace/projects", permission: "admin:read" },
  ] },
  { label: "Документи и медии", items: [
    { label: "Медиен център", href: "/admin/workspace/media", permission: "media:manage" },
    { label: "Медийно студио", href: "/admin/workspace/media-studio", permission: "content:draft" },
    { label: "Технически документи", href: "/admin/workspace/documents", permission: "admin:read" },
  ] },
  { label: "Деловодство", items: [{ label: "Служебен регистър", href: "/admin/workspace/register", permission: "registry:read" }] },
  { label: "Уебсайт", items: [
    { label: "Страници", href: "/admin/workspace/pages", permission: "content:draft" },
    { label: "Преводи", href: "/admin/workspace/translations", permission: "content:draft" },
  ] },
  { label: "Наследен каталог", items: [
    { label: "Преглед на импорта", href: "/admin/legacy", permission: "admin:read" },
    { label: "Пакети", href: "/admin/legacy/batches", permission: "admin:read" },
    { label: "Изходни записи", href: "/admin/legacy/records", permission: "admin:read" },
    { label: "Кандидати за дубликати", href: "/admin/legacy/duplicates", permission: "admin:read" },
    { label: "Спецификации", href: "/admin/legacy/specifications", permission: "admin:read" },
    { label: "Липсваща информация", href: "/admin/legacy/missing", permission: "admin:read" },
    { label: "Преглед на медии", href: "/admin/legacy/media", permission: "media:manage" },
    { label: "Търговски данни", href: "/admin/legacy/commercial", permission: "admin:read" },
    { label: "Опашка за публикация", href: "/admin/legacy/publication", permission: "content:publish" },
    { label: "История", href: "/admin/legacy/history", permission: "admin:read" },
    { label: "Оценка на хранилището", href: "/admin/legacy/storage", permission: "media:manage" },
  ] },
  { label: "Системна администрация", items: [
    { label: "Служители", href: "/admin/staff", permission: "staff:manage", ownerOnly: true },
    { label: "Одитна история", href: "/admin/audit", permission: "staff:manage", ownerOnly: true },
    { label: "Настройки", href: "/admin/workspace/settings", permission: "presence:touch" },
  ] },
];

export type WorkspaceModule = {
  slug: string;
  title: string;
  summary: string;
  phase: string;
  permission: AdminPermission;
};

export const WORKSPACE_MODULES: readonly WorkspaceModule[] = [
  { slug: "machines", title: "Досие на машините", summary: "Машини и свързани оферти.", phase: "", permission: "admin:read" },
  { slug: "rentals", title: "Оферти за наем", summary: "Оферти за наем и потвърден статус на наличност.", phase: "", permission: "admin:read" },
  { slug: "sales", title: "Оферти за продажба", summary: "Оферти за продажба с цени и статуси за преглед.", phase: "", permission: "admin:read" },
  { slug: "categories", title: "Категории и спецификации", summary: "Управление на категории и дефиниции с динамично въвеждане на типизирани спецификации.", phase: "PHASE 08.2", permission: "admin:read" },
  { slug: "availability", title: "Наличност", summary: "Потвърдените и неизвестните статуси са показани отделно. Резервациите имат отделен защитен процес.", phase: "", permission: "admin:read" },
  { slug: "media", title: "Медиен център", summary: "Преглед на изображенията и свързаните машинни досиета.", phase: "", permission: "media:manage" },
  { slug: "documents", title: "Технически документи", summary: "Частна библиотека с версии и контролирани връзки.", phase: "", permission: "admin:read" },
  { slug: "services", title: "Сервиз", summary: "Административното управление на сервизни записи предстои.", phase: "Бъдещ бизнес модул", permission: "admin:read" },
  { slug: "transport", title: "Специализиран транспорт", summary: "Административното управление на транспортни услуги предстои.", phase: "Бъдещ бизнес модул", permission: "admin:read" },
  { slug: "projects", title: "Завършени проекти", summary: "Административното управление на проектни записи предстои.", phase: "Бъдещ бизнес модул", permission: "admin:read" },
  { slug: "pages", title: "Страници на сайта", summary: "Редакция и публикуване на представителните страници.", phase: "", permission: "content:draft" },
  { slug: "translations", title: "Преводи", summary: "Работните потоци за превод и преглед в BG, EN, EL и SR предстоят.", phase: "PHASE 10", permission: "content:draft" },
  { slug: "inquiries", title: "Клиентски запитвания", summary: "Записването, възлагането и обработката на клиентски запитвания предстоят.", phase: "PHASE 11", permission: "admin:read" },
  { slug: "settings", title: "Настройки", summary: "Лични предпочитания и фирмени данни.", phase: "", permission: "presence:touch" },
];

export type LegacyView = { slug: string; title: string; summary: string; permission: AdminPermission };

export const LEGACY_VIEWS: readonly LegacyView[] = [
  { slug: "batches", title: "Пакети за импорт", summary: "Идентификатор на пакет, напредък, валидиране, сверяване и възстановяване ще се показват след одобрен пилот.", permission: "admin:read" },
  { slug: "records", title: "Преглед на изходни записи", summary: "Изходните идентификатори, категориите, спецификациите, търговските данни и целевите връзки изискват човешка проверка.", permission: "admin:read" },
  { slug: "duplicates", title: "Кандидати за дубликати", summary: "Кандидатите ще се сравняват за решение от човек. Автоматично сливане на физически машини няма да се извършва.", permission: "admin:read" },
  { slug: "specifications", title: "Преглед на спецификации", summary: "Източникова стойност, нормализиран кандидат, мерна единица, произход и статус на проверка ще бъдат сравнявани.", permission: "admin:read" },
  { slug: "missing", title: "Липсваща или конфликтна информация", summary: "Липсващи, невалидни и неизвестни стойности ще бъдат разграничавани; празно поле не се превръща в нула.", permission: "admin:read" },
  { slug: "media", title: "Преглед на изходни медии", summary: "Цялост, основно изображение, галерия, PDF връзки, класификация и право за публикация ще изискват човешко одобрение.", permission: "media:manage" },
  { slug: "commercial", title: "Търговски преглед", summary: "Исторически цени и условия се разглеждат отделно от потвърдените текущи търговски данни.", permission: "admin:read" },
  { slug: "publication", title: "Опашка за публикация", summary: "Публикацията остава отделно човешко решение; този екран не одобрява и не публикува записи.", permission: "content:publish" },
  { slug: "history", title: "История и сверяване", summary: "Операции, решения и резултати от сверяване ще бъдат свързани с одит след M10-PILOT.", permission: "admin:read" },
  { slug: "storage", title: "Оценка на хранилището", summary: "Ще се използват измерени обеми, обработка и разходи. Не се извършва качване или промяна на платен план.", permission: "media:manage" },
];

export function visibleAdminNavigation(roles: readonly StaffRole[]): AdminNavGroup[] {
  return ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(item => !/^\/admin\/legacy(?:\/|$)/.test(item.href) /* STAIGER_HIDE_LEGACY */).filter((item) => (!item.permission || hasPermission(roles, item.permission)) && (!item.ownerOnly || roles.includes("owner"))),
  })).filter((group) => group.items.length > 0);
}



