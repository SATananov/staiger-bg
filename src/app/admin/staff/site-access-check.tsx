import "server-only";
import { redirect } from "next/navigation";
import type { StaffContext } from "@/lib/admin/access";
import { hasPermission } from "@/lib/admin/permissions";
import { SITE_ACCESS_KEYS } from "./site-access-model";

type Module = "settings" | "branding" | "hero" | "navigation" | "holiday";
export async function requireSiteAccess(staff: StaffContext, module: Module) {
  const check = async (action: string) => {
    const key = `site.${module}.${action}`;
    if (!SITE_ACCESS_KEYS.includes(key)) return false;
    const { data, error } = await staff.client.rpc("staff_v6_site_check", { p_key: key });
    return !error && data === true;
  };
  const [read, edit, publish] = await Promise.all([
    check("read"), check(module === "holiday" ? "publish" : "edit"), check("publish"),
  ]);
  if (!read) redirect("/admin/denied");
  return {
    edit: edit && hasPermission(staff.roles, module === "holiday" ? "content:publish" : "content:draft"),
    publish: publish && hasPermission(staff.roles, "content:publish"),
  };
}
export function SiteReadOnly({ data }: { data: unknown }) {
  return <section><p role="status">Имате достъп за преглед. Редактирането е ограничено.</p>
    <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(data, null, 2)}</pre>
  </section>;
}
