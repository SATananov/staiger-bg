"use server";

import { getStaffAccess } from "@/lib/admin/access";
import { isVerifiedPilotAuthority } from "@/services/cloud-catalog/pilot-review";
import { acceptsLegacyRehearsal, LEGACY_PLAN_SHA256, LEGACY_REHEARSAL_CONFIRMATION } from "@/services/cloud-catalog/legacy-rehearsal";

type FormResult = { status: "idle" | "pass" | "error"; message: string };

export async function rehearseLegacyAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const fail = (message: string): FormResult => ({ status: "error", message });
  const access = await getStaffAccess("staff:manage");
  if (!access.ok) return fail("Изисква се валидна Super Admin сесия с MFA.");
  const { client, roles, aal } = access.context;
  const authority = await client.rpc("phase_foundation_current_authority");
  if (authority.error || !isVerifiedPilotAuthority(authority.data, roles, aal)) return fail("Отказано: не е потвърден Super Admin (Owner, AAL2).");
  if (formData.get("confirmation") !== LEGACY_REHEARSAL_CONFIRMATION ||
      formData.get("archive") !== "confirmed" || formData.get("rollback") !== "confirmed") {
    return fail("Въведете точния код и потвърдете и двете условия.");
  }

  const { data, error } = await client.rpc("hf16_rehearse_legacy", {
    p_plan_sha256: LEGACY_PLAN_SHA256,
    p_confirmation: LEGACY_REHEARSAL_CONFIRMATION,
    p_acknowledge_unclassified: true,
  });
  if (error || !acceptsLegacyRehearsal(data)) {
    const code = error?.code ?? "";
    return fail("STOP: тестът не е потвърден. Не повтаряйте заявката; проверете базата. Код: " + (/^[A-Z0-9]{5}$/.test(code) ? code : "INVALID_RESULT"));
  }
  return { status: "pass", message: "PASS — REHEARSAL_PASS. Временно: 294 машини / 294 обяви (131 продажби, 163 наеми), 17 категории, 1931 галерийни връзки, 3630 производни, 32 с лого, 1807 характеристики. След rollback: 1 машина, 1 обява, 6 производни, 0 одобрени оригинала. Compair и началното състояние са потвърдени непроменени." };
}
