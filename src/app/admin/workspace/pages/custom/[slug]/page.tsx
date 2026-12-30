import styles from "../custom.module.css";
import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {AdminFrame} from "@/app/admin/admin-ui";
import {requireStaffPage} from "@/lib/admin/access";
import {pagesAllowed,requirePagesAccess} from "@/app/admin/staff/pages-access-check";
import {validSlug,emptyContent,type CustomRecord} from "@/lib/custom-pages/model";
import {canPerformAdminOperation} from "@/lib/admin/permissions";
import {CustomEditor} from "../editor";
export default async function Page({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 if(!validSlug(slug))notFound();
 const staff=await requireStaffPage("content:draft");
 await requirePagesAccess(staff);
 if(!await pagesAllowed(staff,"edit"))redirect("/admin/denied");
 const {data,error}=await staff.client.rpc("custom_page_admin",{p_action:"read",p_slug:slug,p_content:null,p_version:null});
 if(error||!data)notFound();
 const record=data as CustomRecord;
 const canPublish=canPerformAdminOperation(staff.roles,staff.aal,"content:publish")&&await pagesAllowed(staff,"publish");
 return <AdminFrame signedIn staff={staff}><Link className={styles.backLink} href="/admin/workspace/pages/custom">← Нови страници</Link>
  <CustomEditor initial={record} fallback={emptyContent()} canPublish={canPublish}/></AdminFrame>;
}
