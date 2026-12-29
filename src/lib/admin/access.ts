import "server-only";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { canPerformAdminOperation, normalizeStaffRoles, type AdminPermission, type StaffRole } from "./permissions";

export type StaffContext = {
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  userId: string;
  email: string;
  roles: StaffRole[];
  aal: "aal1" | "aal2";
  photoOnly: boolean;
};

export type AccessResult =
  | { ok: true; context: StaffContext }
  | { ok: false; reason: "unauthenticated" | "not_staff" | "mfa_required" | "forbidden" | "unavailable" };

export async function getStaffAccess(permission?: AdminPermission): Promise<AccessResult> {
  let client: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  try {
    client = await createSupabaseServerClient();
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) return { ok: false, reason: "unauthenticated" };

  const { data: roleData, error: roleError } = await client.rpc("phase06_current_staff_roles");
  if (roleError) return { ok: false, reason: "unavailable" };
  const roles = normalizeStaffRoles(roleData);
  if (roles.length === 0) return { ok: false, reason: "not_staff" };

  const { data: assurance, error: assuranceError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError) return { ok: false, reason: "unavailable" };
  const aal = assurance.currentLevel === "aal2" ? "aal2" : "aal1";
  const {data: photoOnly, error: modeError} = await client.rpc("staff_photo_only_current");
  if (modeError || typeof photoOnly !== "boolean") return {ok:false,reason:"unavailable"};
  if (photoOnly) {
    const pathname=(await headers()).get("x-staiger-admin-path")??"";
    const allowed=["/admin/workspace/photo-intake","/admin/profile","/api/admin/photo-intake"];
    const authPath=/^\/admin\/(mfa|login|password|denied|unavailable)(\/|$)/.test(pathname);
    if ((!allowed.includes(pathname) && !authPath) || (permission && permission!=="presence:touch"))
      return {ok:false,reason:"forbidden"};
  }
  const context = { client, userId: userData.user.id, email: userData.user.email ?? "", roles: photoOnly?["employee" as StaffRole]:roles, aal, photoOnly } as const;
  if (permission && !canPerformAdminOperation(roles, aal, permission)) {
    return { ok: false, reason: aal !== "aal2" ? "mfa_required" : "forbidden" };
  }
  return { ok: true, context };
}

export async function requireStaffPage(permission?: AdminPermission): Promise<StaffContext> {
  const access = await getStaffAccess(permission);
  if (!access.ok) {
    if (access.reason === "unauthenticated") redirect("/admin/login?expired=1");
    if (access.reason === "not_staff") redirect("/admin/denied");
    if (access.reason === "mfa_required") redirect("/admin/mfa");
    if (access.reason === "forbidden") {
      const client=await createSupabaseServerClient();
      const {data}=await client.rpc("staff_photo_only_current");
      redirect(data===true?"/admin/workspace/photo-intake":"/admin/denied");
    }
    redirect("/admin/unavailable");
  }
  if (access.context.aal !== "aal2") redirect("/admin/mfa");
  return access.context;
}

export async function requireAuthenticatedPage(): Promise<StaffContext | null> {
  const access = await getStaffAccess();
  if (access.ok) return access.context;
  if (access.reason === "unauthenticated") redirect("/admin/login?expired=1");
  if (access.reason === "not_staff") return null;
  if (access.reason === "unavailable") redirect("/admin/unavailable");
  return null;
}

export async function requireRequestAccess(permission: AdminPermission): Promise<
  | { ok: true; context: StaffContext }
  | { ok: false; status: 401 | 403 | 503; reason: string }
> {
  const access = await getStaffAccess(permission);
  if (!access.ok) {
    const status = access.reason === "unauthenticated" ? 401 : access.reason === "unavailable" ? 503 : 403;
    return { ok: false, status, reason: access.reason };
  }
  if (access.context.aal !== "aal2") return { ok: false, status: 403, reason: "mfa_required" };
  return access;
}
