import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {hasPermission} from "@/lib/admin/permissions";
import {photoSlots,type PhotoSlot} from "@/lib/site-content/photo-slots";
import {AdminFrame,Feedback,adminStyles as styles} from "../../../admin-ui";
import {PhotoManager,type PhotoState} from "./photo-manager";

export default async function PhotosPage() {
 const staff=await requireStaffPage("content:draft");
 const results=await Promise.all(photoSlots.map(async slot=>{
  const {data,error}=await staff.client.rpc("admin_about_photo",{p_action:"read",p_slot:slot,p_version:null,p_key:null});
  return {slot,data:data as PhotoState|null,error};
 }));
 const states=Object.fromEntries(results.map(r=>[r.slot,r.data])) as Record<PhotoSlot,PhotoState>;
 return <AdminFrame signedIn staff={staff}>
  <Link className={styles.secondary} href="/admin/workspace/pages/about">Назад към „За нас“</Link>
  <h1>Снимки за „За нас“</h1>
  <p>Качете снимка за всяка карта. Първо се запазва чернова, след което администратор публикува.</p>
  {results.some(r=>r.error||!r.data)?<Feedback>Снимките не са достъпни. Проверете SQL миграцията.</Feedback>:
   <PhotoManager initial={states} canPublish={hasPermission(staff.roles,"content:publish")}/>}
 </AdminFrame>;
}
