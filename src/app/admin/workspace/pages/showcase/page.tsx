import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {hasPermission} from "@/lib/admin/permissions";
import {showcasePages,isShowcasePage,slotsFor,type ShowcaseSlot} from "@/lib/site-content/showcase";
import {AdminFrame,Feedback,adminStyles as styles} from "../../../admin-ui";
import {ShowcaseManager,type PhotoState} from "./showcase-manager";
const names={service:"Сервиз",transport:"Транспорт",projects:"Проекти"};
export default async function ShowcasePage({searchParams}:{searchParams:Promise<{page?:string}>}) {
 const staff=await requireStaffPage("content:draft");
 const requested=(await searchParams).page??"";
 const page=isShowcasePage(requested)?requested:"service";
 const slots=slotsFor(page);
 const results=await Promise.all(slots.map(async slot=>{
  const {data,error}=await staff.client.rpc("admin_showcase_photo",{p_action:"read",p_slot:slot,p_version:null,p_key:null});
  return {slot,data:data as PhotoState|null,error};
 }));
 const states=Object.fromEntries(results.map(r=>[r.slot,r.data])) as Record<ShowcaseSlot,PhotoState>;
 return <AdminFrame signedIn staff={staff}>
  <Link className={styles.secondary} href="/admin/workspace/pages">Страници на сайта</Link>
  <h1>Снимки за представителните страници</h1>
  <nav aria-label="Страници">{showcasePages.map(p=><Link key={p} className={styles.secondary} href={"/admin/workspace/pages/showcase?page="+p} aria-current={p===page?"page":undefined}>{names[p]}</Link>)}</nav>
  <h2>{names[page]}</h2><p>Качете основна снимка и снимки за трите карти. Публикувайте всяка след преглед.</p>
  {results.some(r=>r.error||!r.data)?<Feedback>Проверете SQL миграцията за снимките.</Feedback>:
   <ShowcaseManager key={page} slots={slots} initial={states} canPublish={hasPermission(staff.roles,"content:publish")}/>}
 </AdminFrame>;
}
