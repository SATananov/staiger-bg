"use server";

import { revalidatePath } from "next/cache";
import { getStaffAccess } from "@/lib/admin/access";
import { isVerifiedPilotAuthority } from "@/services/cloud-catalog/pilot-review";
import { LEGACY_PLAN_SHA256 } from "@/services/cloud-catalog/legacy-rehearsal";
import { acceptsLegacyRelease, acceptsLegacyWithdrawal, LEGACY_RELEASE_CONFIRMATION, LEGACY_WITHDRAW_CONFIRMATION } from "@/services/cloud-catalog/legacy-release";

type FormResult = { status: "idle" | "pass" | "error"; message: string };

export async function publishLegacyAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const fail = (message: string): FormResult => ({ status: "error", message });
  const access = await getStaffAccess("staff:manage");
  if (!access.ok) return fail("Изисква се валидна Super Admin сесия с MFA.");
  const { client, roles, aal } = access.context;
  const authority = await client.rpc("phase_foundation_current_authority");
  if (authority.error || !isVerifiedPilotAuthority(authority.data, roles, aal)) return fail("Отказано: не е потвърден Super Admin (Owner, AAL2).");
  if (formData.get("confirmation") !== LEGACY_RELEASE_CONFIRMATION ||
      formData.get("archive") !== "confirmed" || formData.get("release") !== "confirmed") {
    return fail("Въведете точния код и потвърдете и двете условия.");
  }
  const { data, error } = await client.rpc("hf16_publish_legacy", {
    p_plan_sha256: LEGACY_PLAN_SHA256,
    p_confirmation: LEGACY_RELEASE_CONFIRMATION,
    p_acknowledge_unclassified: true,
    p_confirm_release: true,
  });
  const code = error?.code ?? "";
  if (error || !acceptsLegacyRelease(data)) return fail("STOP: публикацията не е потвърдена. Не повтаряйте заявката; проверете базата. Код: " + (/^[A-Z0-9]{5}$/.test(code) ? code : "INVALID_RESULT"));
  revalidatePath("/admin/workspace/legacy-publication");
  return { status: "pass", message: "PASS — PUBLISHED. 294 обяви, 1 931 галерийни връзки, 3 630 одобрени производни, 0 одобрени оригинала. Оттеглянето беше успешно тествано с rollback." };
}

export async function withdrawLegacyAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const fail = (message: string): FormResult => ({ status: "error", message });
  const access = await getStaffAccess("staff:manage");
  if (!access.ok) return fail("Изисква се валидна Super Admin сесия с MFA.");
  const { client, roles, aal } = access.context;
  const authority = await client.rpc("phase_foundation_current_authority");
  if (authority.error || !isVerifiedPilotAuthority(authority.data, roles, aal)) return fail("Отказано: не е потвърден Super Admin (Owner, AAL2).");
  if (formData.get("confirmation") !== LEGACY_WITHDRAW_CONFIRMATION || formData.get("withdraw") !== "confirmed") return fail("Потвърдете с точния код.");
  const { data, error } = await client.rpc("hf16_withdraw_legacy", {
    p_confirmation: LEGACY_WITHDRAW_CONFIRMATION, p_confirm_withdraw: true,
  });
  const code = error?.code ?? "";
  if (error || !acceptsLegacyWithdrawal(data)) return fail("STOP: оттеглянето не е потвърдено. Не повтаряйте заявката; проверете базата. Код: " + (/^[A-Z0-9]{5}$/.test(code) ? code : "INVALID_RESULT"));
  revalidatePath("/admin/workspace/legacy-publication");
  return { status: "pass", message: "PASS — WITHDRAWN. 293 наследени обяви са върнати в чернова, Compair и неговите снимки остават публични. Не са изтрити файлове." };
}
