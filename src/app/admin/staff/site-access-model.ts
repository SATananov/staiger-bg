export const SITE_ACCESS_GROUPS = [
  { key: "settings", label: "Настройки на сайта", actions: ["read", "edit", "publish"] },
  { key: "branding", label: "Брандинг", actions: ["read", "edit", "publish"] },
  { key: "hero", label: "Начален слайдер", actions: ["read", "edit", "publish"] },
  { key: "navigation", label: "Навигация", actions: ["read", "edit", "publish"] },
  { key: "holiday", label: "Празничен изглед", actions: ["read", "publish"] },
] as const;
export const SITE_ACTION_LABELS = { read: "Преглед", edit: "Редактиране", publish: "Публикуване / прилагане" };
export const SITE_ACCESS_KEYS: readonly string[] = SITE_ACCESS_GROUPS.flatMap(group =>
  group.actions.map(action => `site.${group.key}.${action}`));
