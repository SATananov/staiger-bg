import { redirect } from "next/navigation";
import { getStaffAccess } from "@/lib/admin/access";

export default async function MfaGatePage() {
  const access = await getStaffAccess();
  if (!access.ok) {
    if (access.reason === "unauthenticated") redirect("/admin/login?expired=1");
    if (access.reason === "not_staff") redirect("/admin/denied");
    redirect("/admin/unavailable");
  }
  if (access.context.aal === "aal2") redirect("/admin");
  const { data: factors, error } = await access.context.client.auth.mfa.listFactors();
  if (error) redirect("/admin/unavailable");
  redirect(factors.totp.some((factor) => factor.status === "verified") ? "/admin/mfa/challenge" : "/admin/mfa/enroll");
}
