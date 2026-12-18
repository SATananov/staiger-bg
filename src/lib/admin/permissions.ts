export type StaffRole = "owner" | "admin" | "editor" | "clerk" | "employee";
export type AdminPermission =
  | "admin:read"
  | "content:draft"
  | "content:publish"
  | "media:manage"
  | "staff:manage"
  | "documents:owner"
  | "registry:read"
  | "registry:write"
  | "customers:manage"
  | "presence:touch";

const ROLE_PERMISSIONS: Record<StaffRole, ReadonlySet<AdminPermission>> = {
  owner: new Set(["admin:read", "content:draft", "content:publish", "media:manage", "staff:manage", "documents:owner", "registry:read", "registry:write", "customers:manage", "presence:touch"]),
  admin: new Set(["admin:read", "content:draft", "content:publish", "media:manage", "customers:manage", "presence:touch"]),
  editor: new Set(["admin:read", "content:draft", "presence:touch"]),
  clerk: new Set(["registry:read", "registry:write", "presence:touch"]),
  employee: new Set(["registry:read", "presence:touch"]),
};

export function normalizeStaffRoles(value: unknown): StaffRole[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((role): role is StaffRole => role === "owner" || role === "admin" || role === "editor" || role === "clerk" || role === "employee"))];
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
