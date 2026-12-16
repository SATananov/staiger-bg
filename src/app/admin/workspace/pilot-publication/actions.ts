"use server";

import { revalidatePath } from "next/cache";
import { getStaffAccess } from "@/lib/admin/access";
import { PILOT, isPilotMain, isSuccessfulRehearsal, isSuccessfulRelease, isSuccessfulRetraction, isVerifiedPilotAuthority } from "@/services/cloud-catalog/pilot-review";

type FormResult = { status: "idle" | "pass" | "error"; message: string };

export async function rehearseCompairAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const fail = (message: string): FormResult => ({ status: "error", message });
  const access = await getStaffAccess("staff:manage");
  if (!access.ok) return fail("Изисква се валидна Super Admin сесия с MFA.");
  const { client, roles, aal } = access.context;
  const authority = await client.rpc("phase_foundation_current_authority");
  if (authority.error || !isVerifiedPilotAuthority(authority.data, roles, aal)) return fail("Отказано: не е потвърден Super Admin (Owner, AAL2).");

  const main = formData.get("main");
  if (!isPilotMain(main) || formData.get("review") !== "confirmed") return fail("Изберете основна снимка и потвърдете прегледа.");
  const { data, error } = await client.rpc("hf15_rehearse_compair", {
    p_expected_machine_version: PILOT.machineVersion,
    p_expected_listing_version: PILOT.listingVersion,
    p_main_original_id: main,
    p_confirm_review: true,
  });
  if (error || !isSuccessfulRehearsal(data, main)) {
    // No API response, token, storage key, or private details are shown.
    return fail("STOP: тестът не премина. Не повтаряйте заявката; проверете дали SQL инсталацията е завършила и изпратете кода на грешката: " + (/^[A-Z0-9]{5}$/.test(error?.code ?? "") ? error?.code : "INVALID_RESULT"));
  }
  const cover = PILOT.photos.find(photo => photo.originalId === main);
  return { status: "pass", message: `PASS — REHEARSAL_PASS. Основна снимка ${(cover?.sortOrder ?? 0) + 1}; временно 3 снимки / 6 производни; след rollback 0 публикувани машини, 0 обяви, 0 одобрени изображения. Версии 66 / 1.` };
}

export async function publishCompairAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const fail = (message: string): FormResult => ({ status: "error", message });
  const access = await getStaffAccess("staff:manage");
  if (!access.ok) return fail("Изисква се валидна Super Admin сесия с MFA.");
  const { client, roles, aal } = access.context;
  const authority = await client.rpc("phase_foundation_current_authority");
  if (authority.error || !isVerifiedPilotAuthority(authority.data, roles, aal)) return fail("Отказано: не е потвърден Super Admin (Owner, AAL2).");
  if (formData.get("code") !== PILOT.code || formData.get("release") !== "confirmed") return fail("Въведете точния инвентарен номер и потвърдете реалната публикация.");
  const { data, error } = await client.rpc("hf15_publish_pilot", {
    p_expected_machine_version: PILOT.machineVersion, p_expected_listing_version: PILOT.listingVersion,
    p_main_original_id: PILOT.photos[0].originalId, p_confirm_review: true,
  });
  if (error || !isSuccessfulRelease(data)) return fail("STOP: публикацията не е потвърдена. Не повтаряйте заявката; проверете състоянието в базата. Код: " + (/^[A-Z0-9]{5}$/.test(error?.code ?? "") ? error?.code : "INVALID_RESULT"));
  revalidatePath("/admin/workspace/pilot-publication");
  return { status: "pass", message: "PASS — Compair е публикуван с 3 снимки и 6 производни; тестът за оттегляне също премина." };
}

export async function retractCompairAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const fail = (message: string): FormResult => ({ status: "error", message });
  const access = await getStaffAccess("staff:manage");
  if (!access.ok) return fail("Изисква се валидна Super Admin сесия с MFA.");
  const { client, roles, aal } = access.context;
  const authority = await client.rpc("phase_foundation_current_authority");
  if (authority.error || !isVerifiedPilotAuthority(authority.data, roles, aal)) return fail("Отказано: не е потвърден Super Admin (Owner, AAL2).");
  if (formData.get("code") !== PILOT.code || formData.get("retract") !== "confirmed") return fail("Потвърдете оттеглянето с точния инвентарен номер.");
  const machineVersion = Number(formData.get("machineVersion")), listingVersion = Number(formData.get("listingVersion"));
  if (!Number.isSafeInteger(machineVersion) || machineVersion <= PILOT.machineVersion ||
      !Number.isSafeInteger(listingVersion) || listingVersion <= PILOT.listingVersion) return fail("Невалидни версии. Презаредете страницата.");
  const { data, error } = await client.rpc("hf15_retract_compair", {
    p_expected_machine_version: machineVersion, p_expected_listing_version: listingVersion, p_confirm_retract: true,
  });
  if (error || !isSuccessfulRetraction(data)) return fail("STOP: оттеглянето не е потвърдено. Проверете данните; не повтаряйте заявката. Код: " + (/^[A-Z0-9]{5}$/.test(error?.code ?? "") ? error?.code : "INVALID_RESULT"));
  revalidatePath("/admin/workspace/pilot-publication");
  return { status: "pass", message: "PASS — Compair е оттеглен. Няма публикувани машини, обяви или одобрени изображения. Версиите са увеличени." };
}
