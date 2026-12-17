import type { StaffRole } from "./permissions";

export const STAFF_ROLE_OPTIONS: readonly { value: StaffRole; label: string }[] = [
  { value: "employee", label: "Служител" },
  { value: "clerk", label: "Деловодител" },
  { value: "editor", label: "Редактор" },
  { value: "admin", label: "Администратор" },
  { value: "owner", label: "Собственик" },
];

export function staffRoleLabel(role: unknown): string {
  return STAFF_ROLE_OPTIONS.find((option) => option.value === role)?.label ?? "Неизвестна роля";
}

export function staffStatus(row: { disabled_at: string | null; is_system_admin: boolean; roles: readonly unknown[] }): string {
  if (row.disabled_at) return "Достъпът е спрян";
  return row.is_system_admin || row.roles.length ? "Активен" : "Без предоставени права";
}

export function invitationStatus(status: string, expiry: string, now = Date.now()): string {
  if (Date.parse(expiry) <= now) return "Изтекла";
  return status === "sent" ? "Изпратена" : "Очаква потвърждение за изпращане";
}
