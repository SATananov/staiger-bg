export type StaffRole = "owner" | "admin" | "editor";
export type AdminPermission =
  | "admin:read"
  | "content:draft"
  | "content:publish"
  | "media:manage"
  | "staff:manage"
  | "documents:owner";

const ROLE_PERMISSIONS: Record<StaffRole, ReadonlySet<AdminPermission>> = {
  owner: new Set(["admin:read", "content:draft", "content:publish", "media:manage", "staff:manage", "documents:owner"]),
  admin: new Set(["admin:read", "content:draft", "content:publish", "media:manage"]),
  editor: new Set(["admin:read", "content:draft"]),
};

export function normalizeStaffRoles(value: unknown): StaffRole[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((role): role is StaffRole => role === "owner" || role === "admin" || role === "editor"))];
}

export function hasPermission(roles: readonly StaffRole[], permission: AdminPermission): boolean {
  return roles.some((role) => ROLE_PERMISSIONS[role].has(permission));
}

export function canPerformAdminOperation(roles: readonly StaffRole[], aal: "aal1" | "aal2", permission: AdminPermission): boolean {
  return aal === "aal2" && hasPermission(roles, permission);
}

export function safeAdminReturnPath(value: string | null | undefined, fallback = "/admin"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\r\n]/.test(value)) return fallback;
  try {
    const parsed = new URL(value, "https://staiger.invalid");
    if (parsed.origin !== "https://staiger.invalid" || !(parsed.pathname === "/admin" || parsed.pathname.startsWith("/admin/"))) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
