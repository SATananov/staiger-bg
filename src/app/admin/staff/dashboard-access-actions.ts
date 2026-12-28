"use server";
import { redirect } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { UUID } from "@/lib/admin/dossier-model";
import { DASHBOARD_ACCESS_KEYS } from "./dashboard-access-model";

export async function saveDashboardAccess(form: FormData): Promise<void> {
  const staff = await requireStaffPage("staff:manage");
  if (!staff.roles.includes("owner")) redirect("/admin/denied");
  const target = String(form.get("target") ?? "");
  if (!UUID.test(target)) redirect("/admin/staff");
  const base = `/admin/staff/${target}?tab=rights&dashboardResult=`;
  const rawVersion = String(form.get("version") ?? "");
  const version = Number(rawVersion);
  const denied = form.getAll("denied");
  if (!/^\d+$/.test(rawVersion) || !Number.isSafeInteger(version) || version >= 2147483647 ||
      denied.some(key => typeof key !== "string" || !DASHBOARD_ACCESS_KEYS.includes(key))) redirect(base + "invalid");
  const { error } = await staff.client.rpc("staff_v21_dashboard_save", {
    p_target: target, p_version: version, p_denied: denied as string[],
  });
  redirect(base + (error ? error.code === "40001" ? "conflict" : "error" : "saved"));
}
