import Link from "next/link";
import {AdminFrame} from "@/app/admin/admin-ui";
import {requireStaffPage} from "@/lib/admin/access";
import {pagesAllowed,requirePagesAccess} from "@/app/admin/staff/pages-access-check";
import {redirect} from "next/navigation";
import styles from "./custom.module.css";
export default async function Page(){
 const staff=await requireStaffPage("content:draft");await requirePagesAccess(staff);
 if(!await pagesAllowed(staff,"edit"))redirect("/admin/denied");
 const {data,error}=await staff.client.rpc("custom_page_admin",{p_action:"list",p_slug:null,p_content:null,p_version:null});
 const rows=(data??[]) as {slug:string;draft:{texts:{bg:{title:string}}}|null;published:unknown;publishedVersion:number|null;version:number}[];
 return <AdminFrame signedIn staff={staff}><div className={styles.editor}>
  <Link href="/admin/workspace/pages">← Страници на сайта</Link>
  <header className={styles.toolbar}><h1>Нови страници</h1><Link href="/admin/workspace/pages/custom/new">+ Нова страница</Link></header>
  {error?<p role="alert">Библиотеката на страниците не е достъпна. Проверете миграцията.</p>:
   !rows.length?<p>Все още няма допълнителни страници.</p>:rows.map(r=><article className={styles.panel} key={r.slug}>
    <strong>{r.draft?.texts.bg.title||r.slug}</strong><small>/{r.slug} · {r.publishedVersion===r.version?"Публикувано":"Чернова"}</small>
    <Link href={"/admin/workspace/pages/custom/"+r.slug}>Редактирай</Link>
   </article>)}
 </div></AdminFrame>;
}
