import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {hasPermission} from "@/lib/admin/permissions";
import {AdminFrame} from "@/app/admin/admin-ui";
import {NavigationEditor} from "./editor";
export const dynamic="force-dynamic";
export default async function Page(){
 const staff=await requireStaffPage("content:draft");
 const {data,error}=await staff.client.rpc("site_navigation_admin",{p_action:"read"});
 return <AdminFrame signedIn staff={staff}>
  <p><Link href="/admin/workspace/pages">← Назад към страниците</Link></p>
  {error||!data?<p role="alert">Настройките не са достъпни. Приложете SQL миграцията и проверете правата.</p>:
   <NavigationEditor initial={data} canPublish={hasPermission(staff.roles,"content:publish")}/>}
 </AdminFrame>;
}
