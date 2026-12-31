"use server";

import { redirect } from "next/navigation";
import { getStaffAccess } from "@/lib/admin/access";
import { safeAdminReturnPath } from "@/lib/admin/permissions";

type MfaVerificationState = { message: string };
const verificationFailure = "Кодът не беше потвърден. Проверете кода и опитайте отново.";

export async function verifyMfaAction(_previousState: MfaVerificationState, formData: FormData): Promise<MfaVerificationState> {
  const submittedCode = formData.get("code");
  if (typeof submittedCode !== "string" || !/^\d{6,8}$/.test(submittedCode)) {
    return { message: "Въведете текущия TOTP код." };
  }

  const access = await getStaffAccess();
  if (!access.ok) {
    if (access.reason === "unauthenticated") redirect("/admin/login?expired=1");
    if (access.reason === "not_staff") redirect("/admin/denied");
    if (access.reason === "unavailable") redirect("/admin/unavailable");
    redirect("/admin/denied");
  }

  const nextPathValue = formData.get("nextPath");
  const nextPath = safeAdminReturnPath(typeof nextPathValue === "string" ? nextPathValue : null);
  if (access.context.aal === "aal2") redirect(nextPath);

  let result: "verified" | "missing-factor" | "failed" = "failed";
  try {
    const { data: factors, error: factorsError } = await access.context.client.auth.mfa.listFactors();
    if (!factorsError) {
      const factor = factors.totp.find((candidate) => candidate.status === "verified");
      if (!factor) {
        result = "missing-factor";
      } else {
        const { data: challenge, error: challengeError } = await access.context.client.auth.mfa.challenge({ factorId: factor.id });
        if (!challengeError && challenge?.id) {
          const { error: verifyError } = await access.context.client.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.id, code: submittedCode });
          if (!verifyError) {
            const { data: assurance, error: assuranceError } = await access.context.client.auth.mfa.getAuthenticatorAssuranceLevel();
            if (!assuranceError && assurance.currentLevel === "aal2") result = "verified";
          }
        }
      }
    }
  } catch {
    result = "failed";
  }

  if (result === "missing-factor") redirect(`/admin/mfa/enroll?next=${encodeURIComponent(nextPath)}`);
  if (result === "verified") redirect(nextPath);
  return { message: verificationFailure };
}