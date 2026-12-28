import {pagesAllowed,requirePagesAccess} from "@/app/admin/staff/pages-access-check";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {hasPermission} from "@/lib/admin/permissions";
import {pageSlugs,pageLocales,isPageSlug,parsePageContent} from "@/lib/site-content/model";
import {defaultPages} from "@/lib/site-content/defaults";
import {AdminFrame} from "../../admin-ui";
import {TranslationEditor} from "./editor";
import styles from "./editor.module.css";
export const dynamic="force-dynamic";
export default async function Translations({searchParams}:{searchParams:Promise<{page?:string;lang?:string;result?:string}>}){
 const staff=await requireStaffPage("content:draft");
 await requirePagesAccess(staff);
 const [canEdit,publishAllowed]=await Promise.all([pagesAllowed(staff,"edit"),pagesAllowed(staff,"publish")]);
 const q=await searchParams;
 const slug=q.page&&isPageSlug(q.page)?q.page:"about";
 const lang=pageLocales.find(l=>l===q.lang)??"en";
 const {data,error}=await staff.client.rpc("admin_site_page",{p_action:"read",p_slug:slug,p_version:null,p_content:null});
 const record=data as {version?:number;draft?:unknown;published?:unknown}|null;
 const messages:Record<string,string>={saved:"Черновата е запазена.",published:"Версията е публикувана.",invalid:"Проверете всички задължителни полета.",conflict:"Има по-нова версия. Отворете страницата отново преди запис.",error:"Записът не успя."};
 return <AdminFrame signedIn staff={staff}>
 <div className={styles.wrap}>
 <Link className={styles.link} href="/admin/workspace/pages">← Към страниците</Link>
 <h1>Преводи на сайта</h1>
 <p>Редактирайте езиковите версии с българския текст за справка.</p>
 <nav className={styles.links} aria-label="Страници">
 {pageSlugs.map(s=><Link key={s} className={s===slug?styles.active:styles.link} href={"/admin/workspace/translations?page="+s+"&lang="+lang}>{({about:"За нас",service:"Сервиз",transport:"Транспорт",projects:"Проекти"})[s]}</Link>)}
 <Link className={styles.link} href="/admin/workspace/pages/home-hero">Начало · Слайдер</Link>
 </nav>
 {q.result&&messages[q.result]&&<p role="status">{messages[q.result]}</p>}
 {error||typeof record?.version!=="number"?<p role="alert">Редакторът временно не е достъпен.</p>:
 <TranslationEditor canEdit={canEdit} key={slug+":"+record.version+":"+(q.result??"")} slug={slug} lang={lang} version={record.version}
 initial={parsePageContent(record.draft)??parsePageContent(record.published)??defaultPages[slug]}
 hasDraft={!!parsePageContent(record.draft)} canPublish={publishAllowed&&hasPermission(staff.roles,"content:publish")}/>}
 </div></AdminFrame>
}
