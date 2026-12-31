"use server";

import { redirect } from "next/navigation";
import { getStaffAccess } from "@/lib/admin/access";
import { safeAdminReturnPath, type StaffRole } from "@/lib/admin/permissions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { getSiteOrigin } from "@/lib/supabase/config";
import { cookies } from "next/headers";
import { publicHomepagePath, resolveStaffLocale, STAFF_LOCALE_COOKIE } from "@/lib/admin/staff-locale";
import { terminateStaffSession } from "@/lib/admin/logout";
import { getPasswordAccess, passwordAccessDestination } from "@/lib/admin/password-access";

const roleValues = new Set<StaffRole>(["owner", "admin", "editor", "clerk", "employee"]);
const safeDestination = (value: FormDataEntryValue | null) => safeAdminReturnPath(typeof value === "string" ? value : null);

export async function loginAction(formData: FormData): Promise<void> {
  const cookieStore = await cookies();
  const locale = resolveStaffLocale(formData.get("staffLocale"), cookieStore.get(STAFF_LOCALE_COOKIE)?.value);
  cookieStore.set(STAFF_LOCALE_COOKIE, locale, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeDestination(formData.get("next"));
  if (email.length > 254 || !email.includes("@") || password.length < 1 || password.length > 1024) {
    redirect("/admin/login?error=1");
  }
  let supabase;
  try { supabase = await createSupabaseServerClient(); } catch { redirect("/admin/unavailable"); }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/admin/login?error=1");
  const { data: userResult, error: userError } = await supabase.auth.getUser();
  if (userError || !userResult.user) redirect("/admin/login?error=1");
  const { data: roleData, error: roleError } = await supabase.rpc("phase06_current_staff_roles");
  if (roleError) redirect("/admin/unavailable");
  if (!Array.isArray(roleData) || roleData.length === 0) redirect("/admin/denied");
  const { data: aal, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalError) redirect("/admin/unavailable");
  if (aal.currentLevel === "aal2") redirect(next);
  const { data: factors, error: factorError } = await supabase.auth.mfa.listFactors();
  if (factorError) redirect("/admin/unavailable");
  const verifiedTotp = factors.totp.some((factor) => factor.status === "verified");
  const target = verifiedTotp ? "/admin/mfa/challenge" : "/admin/mfa/enroll";
  redirect(`${target}?next=${encodeURIComponent(next)}`);
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  const locale = resolveStaffLocale(cookieStore.get(STAFF_LOCALE_COOKIE)?.value);
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    redirect("/admin?logout=failed");
  }
  const terminated = await terminateStaffSession((options) => supabase.auth.signOut(options));
  if (!terminated) redirect("/admin?logout=failed");
  redirect(publicHomepagePath(locale));
}

export async function requestPasswordRecoveryAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  try {
    if (email.length <= 254 && email.includes("@")) {
      const supabase = await createSupabaseServerClient();
      const redirectTo = new URL("/auth/confirm?next=%2Fadmin%2Fpassword%2Fupdate", getSiteOrigin()).toString();
      await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    }
  } catch {
    // Keep recovery responses generic and avoid account-existence disclosure.
  }
  redirect("/admin/password/recovery-sent");
}

export async function updatePasswordAction(formData: FormData): Promise<void> {
  const setup = formData.get("setup") === "1";
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 12 || password.length > 128 || password !== confirm) redirect("/admin/password/update?error=1" + (setup ? "&setup=1" : ""));
  let supabase;
  try { supabase = await createSupabaseServerClient(); } catch { redirect("/admin/unavailable"); }
  const destination = passwordAccessDestination(await getPasswordAccess(supabase));
  if (destination) redirect(destination);
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/admin/password/update?error=1" + (setup ? "&setup=1" : ""));
  const signedOut = await terminateStaffSession((options) => supabase.auth.signOut(options));
  redirect(signedOut ? "/admin/login?passwordUpdated=1" : "/admin/login?passwordUpdated=1&sessionCleanup=failed");
}

export async function activateInvitationAction(): Promise<void> {
  let supabase;
  try { supabase = await createSupabaseServerClient(); } catch { redirect("/admin/unavailable"); }
  const { data: user, error: userError } = await supabase.auth.getUser();
  if (userError || !user.user) redirect("/admin/login?expired=1");
  const { error } = await supabase.rpc("phase06_activate_staff_invitation");
  if (error) redirect("/admin/denied?invite=1");
  redirect("/admin/password/update?setup=1");
}

export async function inviteStaffAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "editor") as StaffRole;
  const access = await getStaffAccess("staff:manage");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (access.context.aal !== "aal2" || !access.context.roles.includes("owner")) redirect("/admin/denied");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !roleValues.has(role)) redirect("/admin/staff?tab=invites&invite=error");

  const { data: invitationId, error: prepareError } = await access.context.client.rpc("phase06_request_staff_invitation", {
    p_email: email,
    p_role: role,
  });
  if (prepareError || !invitationId) redirect("/admin/staff?tab=invites&invite=error");

  let invitationSent = false;
  try {
    const admin = createSupabaseServiceClient();
    const redirectTo = new URL("/auth/confirm?next=%2Fadmin%2Factivate", getSiteOrigin()).toString();
    const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
    invitationSent = !error;
  } catch {
    invitationSent = false;
  }

  if (!invitationSent) {
    const { error: cancelError } = await access.context.client.rpc("phase06_cancel_staff_invitation", { p_invitation_id: invitationId });
    redirect(cancelError ? "/admin/staff?tab=invites&invite=delivery_unconfirmed" : "/admin/staff?tab=invites&invite=delivery_failed");
  }
  const { error: markError } = await access.context.client.rpc("phase06_mark_staff_invitation_sent", { p_invitation_id: invitationId });
  if (markError) redirect("/admin/staff?tab=invites&invite=pending");
  redirect("/admin/staff?tab=invites&invite=sent");
}

export async function changeStaffRoleAction(formData: FormData): Promise<void> {
  const userId = String(formData.get("userId") ?? "");
  const role = String(formData.get("role") ?? "") as StaffRole;
  const grantValue = String(formData.get("grant") ?? "");
  const grant = grantValue === "true";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) || !roleValues.has(role) || !["true", "false"].includes(grantValue)) redirect("/admin/staff?change=error");
  const access = await getStaffAccess("staff:manage");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (access.context.aal !== "aal2" || !access.context.roles.includes("owner")) redirect("/admin/denied");
  const protectedTarget = await access.context.client.rpc("admin_v3_staff_list");
  if (protectedTarget.error || !Array.isArray(protectedTarget.data) || !protectedTarget.data.some((row: {user_id?: string; is_system_admin?: boolean}) => row.user_id === userId && row.is_system_admin === false)) redirect("/admin/staff?change=error");
  const { error } = await access.context.client.rpc("phase06_set_staff_role", { p_user_id: userId, p_role: role, p_grant: grant });
  if (error) redirect("/admin/staff?change=error");
  redirect(grant ? "/admin/staff?change=granted" : "/admin/staff?change=revoked");
}

export async function setStaffSuspendedAction(formData: FormData): Promise<void> {
  const userId = String(formData.get("userId") ?? "");
  const suspendedValue = String(formData.get("suspended") ?? "");
  const suspended = suspendedValue === "true";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) || !["true", "false"].includes(suspendedValue)) redirect("/admin/staff?change=error");
  const access = await getStaffAccess("staff:manage");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (access.context.aal !== "aal2" || !access.context.roles.includes("owner")) redirect("/admin/denied");
  const protectedTarget = await access.context.client.rpc("admin_v3_staff_list");
  if (protectedTarget.error || !Array.isArray(protectedTarget.data) || !protectedTarget.data.some((row: {user_id?: string; is_system_admin?: boolean}) => row.user_id === userId && row.is_system_admin === false)) redirect("/admin/staff?change=error");
  const { error } = await access.context.client.rpc("phase06_set_staff_suspended", { p_user_id: userId, p_suspended: suspended });
  if (error) redirect("/admin/staff?change=error");
  redirect(suspended ? "/admin/staff?change=suspended" : "/admin/staff?change=restored");
}

export async function cancelInvitationAction(formData: FormData): Promise<void> {
  const invitationId = String(formData.get("invitationId") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(invitationId)) redirect("/admin/staff?tab=invites&change=error");
  const access = await getStaffAccess("staff:manage");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (access.context.aal !== "aal2" || !access.context.roles.includes("owner")) redirect("/admin/denied");
  const { error } = await access.context.client.rpc("phase06_cancel_staff_invitation", { p_invitation_id: invitationId });
  if (error) redirect("/admin/staff?tab=invites&change=error");
  redirect("/admin/staff?tab=invites&change=cancelled");
}
