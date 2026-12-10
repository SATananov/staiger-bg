import { hasPermission, type AdminPermission, type StaffRole } from "./permissions.ts";

export type AdminNavItem = {
  label: string;
  href: string;
  permission?: AdminPermission;
  ownerOnly?: boolean;
};

export type AdminNavGroup = { label: string; items: readonly AdminNavItem[] };

export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  { label: "Общ преглед", items: [{ label: "Табло", href: "/admin", permission: "admin:read" }] },
  { label: "Машини", items: [
    { label: "Всички машини", href: "/admin/workspace/machines", permission: "admin:read" },
    { label: "Наем", href: "/admin/workspace/rentals", permission: "admin:read" },
    { label: "Продажба", href: "/admin/workspace/sales", permission: "admin:read" },
    { label: "Категории и спецификации", href: "/admin/workspace/categories", permission: "admin:read" },
    { label: "Наличност", href: "/admin/workspace/availability", permission: "admin:read" },
  ] },
  { label: "Документи и медии", items: [
    { label: "Медиен център", href: "/admin/workspace/media", permission: "media:manage" },
    { label: "Технически документи", href: "/admin/workspace/documents", permission: "documents:owner" },
  ] },
  { label: "Бизнес дейности", items: [
    { label: "Сервиз", href: "/admin/workspace/services", permission: "admin:read" },
    { label: "Транспорт", href: "/admin/workspace/transport", permission: "admin:read" },
    { label: "Проекти", href: "/admin/workspace/projects", permission: "admin:read" },
  ] },
  { label: "Уебсайт", items: [
    { label: "Страници", href: "/admin/workspace/pages", permission: "content:draft" },
    { label: "Преводи", href: "/admin/workspace/translations", permission: "content:draft" },
    { label: "Запитвания", href: "/admin/workspace/inquiries", permission: "admin:read" },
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
    { label: "Настройки", href: "/admin/workspace/settings", permission: "admin:read" },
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
  { slug: "machines", title: "Досие на машините", summary: "Един физически актив се свързва с отделни оферти за наем и продажба; Phase 08 ще добави редактиране след одобрение на каталожния модел.", phase: "PHASE 08.1", permission: "admin:read" },
  { slug: "rentals", title: "Оферти за наем", summary: "Каталогът за наем и календарът за наличност не са активни административни операции в тази фаза.", phase: "PHASE 08–09", permission: "admin:read" },
  { slug: "sales", title: "Оферти за продажба", summary: "Търговските данни и текущата наличност изискват човешка проверка преди управление и публикация.", phase: "PHASE 08", permission: "admin:read" },
  { slug: "categories", title: "Категории и спецификации", summary: "Съществуващата схема поддържа динамични дефиниции; редакторът и одобрението предстоят.", phase: "PHASE 08.2", permission: "admin:read" },
  { slug: "availability", title: "Наличност", summary: "Наличностите и резервациите ще бъдат управлявани по отделен бизнес поток; тези екрани не създават или променят резервации.", phase: "PHASE 09", permission: "admin:read" },
  { slug: "media", title: "Медиен център", summary: "Файловият преглед, редактиране и одобрение не са налични тук. Съществуващите API проверки и ограничения за достъп остават в сила.", phase: "PHASE 08.3", permission: "media:manage" },
  { slug: "documents", title: "Технически документи", summary: "Централната библиотека, асоциациите и безопасната обработка предстоят. Няма качване или издаване на файлове от този екран.", phase: "PHASE 08.4–08.5", permission: "documents:owner" },
  { slug: "services", title: "Сервиз", summary: "Административното управление на сервизни записи предстои.", phase: "Бъдещ бизнес модул", permission: "admin:read" },
  { slug: "transport", title: "Специализиран транспорт", summary: "Административното управление на транспортни услуги предстои.", phase: "Бъдещ бизнес модул", permission: "admin:read" },
  { slug: "projects", title: "Завършени проекти", summary: "Административното управление на проектни записи предстои.", phase: "Бъдещ бизнес модул", permission: "admin:read" },
  { slug: "pages", title: "Страници на сайта", summary: "Редакции и одобрение на съдържание предстоят. Публичните страници не се променят оттук.", phase: "Бъдещ CMS модул", permission: "content:draft" },
  { slug: "translations", title: "Преводи", summary: "Работните потоци за превод и преглед в BG, EN, EL и SR предстоят.", phase: "PHASE 10", permission: "content:draft" },
  { slug: "inquiries", title: "Клиентски запитвания", summary: "Записването, възлагането и обработката на клиентски запитвания предстоят.", phase: "PHASE 11", permission: "admin:read" },
  { slug: "settings", title: "Настройки", summary: "Системни настройки не могат да се променят от този екран.", phase: "Бъдещ системен модул", permission: "admin:read" },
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
    items: group.items.filter((item) => (!item.permission || hasPermission(roles, item.permission)) && (!item.ownerOnly || roles.includes("owner"))),
  })).filter((group) => group.items.length > 0);
}
