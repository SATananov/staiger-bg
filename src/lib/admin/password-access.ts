import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { normalizeStaffRoles } from "./permissions";
import { passwordAccessDecision, type PasswordAccess } from "./password-security";

export async function getPasswordAccess(client: Awaited<ReturnType<typeof createSupabaseServerClient>>): Promise<PasswordAccess> {
  try {
    const { data: user, error: userError } = await client.auth.getUser();
    if (userError || !user.user) return "unauthenticated";
    const { data: roles, error: roleError } = await client.rpc("phase06_current_staff_roles");
    if (roleError) return "unavailable";
    if (!normalizeStaffRoles(roles).length) return "not_staff";
    const { data: assurance, error: assuranceError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError) return "unavailable";
    const { data: factors, error: factorsError } = await client.auth.mfa.listFactors();
    if (factorsError) return "unavailable";
    return passwordAccessDecision({ authenticated: true, activeStaff: true,
      assurance: assurance.currentLevel, verifiedFactors: factors.all });
  } catch {
    return "unavailable";
  }
}

export function passwordAccessDestination(access: PasswordAccess): string | null {
  switch (access) {
    case "allowed": return null;
    case "unauthenticated": return "/admin/login?expired=1";
    case "not_staff": return "/admin/denied";
    case "mfa_required": return "/admin/mfa/challenge?next=%2Fadmin%2Fpassword%2Fupdate";
    case "mfa_enroll": return "/admin/mfa/enroll?next=%2Fadmin%2Fpassword%2Fupdate";
    case "mfa_unavailable":
    case "unavailable": return "/admin/unavailable";
  }
}
