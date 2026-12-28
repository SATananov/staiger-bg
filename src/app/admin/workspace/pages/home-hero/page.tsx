import {requireSiteAccess,SiteReadOnly} from "@/app/admin/staff/site-access-check";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {defaultHero,type HeroRecord} from "@/lib/site-content/hero-content";
import {AdminFrame,adminStyles as styles} from "@/app/admin/admin-ui";
import {HeroEditor} from "./hero-editor";
export default async function HomeHeroPage(){
 const staff=await requireStaffPage("content:draft");
 const siteAccess=await requireSiteAccess(staff,"hero");
 const {data,error}=await staff.client.rpc("site_hero_admin",{p_action:"read",p_version:null,p_content:null,p_restore:null});
 return <AdminFrame signedIn staff={staff}>
  <Link className={styles.secondary} href="/admin/workspace/pages">Към страниците</Link>
  <h1>Начална страница · Слайдер</h1>
  {error||!data?<p role="alert">Редакторът не е достъпен. Проверете дали SQL миграцията е изпълнена.</p>:
   !siteAccess.edit?<SiteReadOnly data={data}/>: <HeroEditor initial={data as HeroRecord} defaults={defaultHero()} canPublish={siteAccess.publish}/>}
 </AdminFrame>;
}
