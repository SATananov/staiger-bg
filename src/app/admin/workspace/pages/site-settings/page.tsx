import {requireSiteAccess,SiteReadOnly} from "@/app/admin/staff/site-access-check";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame} from "../../../admin-ui";
import {SiteSettingsEditor} from "./editor";
import Link from "next/link";
export const dynamic="force-dynamic";
export default async function Page(){
 const staff=await requireStaffPage("content:draft");
 const siteAccess=await requireSiteAccess(staff,"settings");
 const {data,error}=await staff.client.rpc("site_settings_admin",{p_action:"read"});
 return <AdminFrame signedIn staff={staff}>
  <p><Link href="/admin/workspace/pages">← Назад към страниците</Link></p>
  {error||!data?<p role="alert">Настройките не са достъпни. Приложете SQL миграцията и проверете правата.</p>:
   !siteAccess.edit?<SiteReadOnly data={data}/>: <SiteSettingsEditor initial={data} canPublish={siteAccess.publish}/>}
 </AdminFrame>;
}
