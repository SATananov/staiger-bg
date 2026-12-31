import "server-only";
import { redirect } from "next/navigation";
import type { StaffContext } from "@/lib/admin/access";
import { hasPermission } from "@/lib/admin/permissions";
import { SITE_ACCESS_KEYS } from "./site-access-model";

type Module = "settings" | "branding" | "hero" | "navigation" | "holiday";
export async function siteModuleAccess(staff: StaffContext, module: Module) {
  const check = async (action: string) => {
    const key = `site.${module}.${action}`;
    if (!SITE_ACCESS_KEYS.includes(key)) return false;
    try {
      const { data, error } = await staff.client.rpc("staff_v6_site_check", { p_key: key });
      return !error && data === true;
    } catch { return false; }
  };
  const [read, edit, publish] = await Promise.all([
    check("read"), check(module === "holiday" ? "publish" : "edit"), check("publish"),
  ]);
  return {
    read,
    edit: read && edit && hasPermission(staff.roles, module === "holiday" ? "content:publish" : "content:draft"),
    publish: read && publish && hasPermission(staff.roles, "content:publish"),
  };
}
export async function requireSiteAccess(staff: StaffContext, module: Module) {
  const access = await siteModuleAccess(staff, module);
  if (!access.read) redirect("/admin/denied");
  return access;
}
export function SiteReadOnly({ data }: { data: unknown }) {
  return <section><p role="status">Имате достъп за преглед. Редактирането е ограничено.</p>
    <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(data, null, 2)}</pre>
  </section>;
}
