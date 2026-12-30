import { pagesAllowed, requirePagesAccess } from "@/app/admin/staff/pages-access-check";
import {TransportEditor} from "./transport-editor";
import {ProjectsEditor} from "./projects-editor";
import {AboutEditor} from "./about-editor";
import {photoSlots,type PhotoSlot} from "@/lib/site-content/photo-slots";

import {ServiceEditor} from "./service-editor";
import {slotsFor,type ShowcaseSlot} from "@/lib/site-content/showcase";
import type {PhotoState} from "../showcase/showcase-manager";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {hasPermission} from "@/lib/admin/permissions";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {isPageSlug,pageLocales,parsePageContent} from "@/lib/site-content/model";
import {defaultPages,pageNames} from "@/lib/site-content/defaults";
import {pageLabels} from "@/lib/site-content/admin-labels";
import {AdminFrame,Feedback,adminStyles as styles} from "../../../admin-ui";
import {PendingButton} from "../../../staff/pending-button";
import {sitePageAction} from "../actions";

const languages={bg:"Български",en:"English",el:"Ελληνικά",sr:"Srpski"};
export default async function EditPage({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{result?:string}>}) {
 const {slug}=await params;
 if(!isPageSlug(slug))notFound();
 const staff=await requireStaffPage("content:draft");
 await requirePagesAccess(staff);
 const canPublish = hasPermission(staff.roles,"content:publish") && await pagesAllowed(staff,"publish");
 const locale=await getAdminLocale(),t=pageLabels(locale);
 const {data,error}=await staff.client.rpc("admin_site_page",{p_action:"read",p_slug:slug,p_version:null,p_content:null});
 const record=data as {draft?:unknown;published?:unknown;version?:number}|null;
 const version=record?.version;
 const content=parsePageContent(record?.draft)??parsePageContent(record?.published)??defaultPages[slug];
 const result=(await searchParams).result;
 const messages:Record<string,[boolean,string]>={saved:[true,t.saved],published:[true,t.done],conflict:[false,t.conflict],invalid:[false,t.invalid],error:[false,t.error]};
 const feedback=result&&Object.hasOwn(messages,result)?messages[result]:null;
 const available=!error&&typeof version==="number";
 const canEditPage = await pagesAllowed(staff,"edit");

 if (available && !canEditPage) {
  return <AdminFrame signedIn staff={staff}>
   <Link className={styles.secondary} href="/admin/workspace/pages">{t.back}</Link>
   <h1>{pageNames[locale][slug]}</h1>
   <section className={styles.section}>
    <p role="status">{locale==="bg"?"Само за преглед":"Read-only"}</p>
    {pageLocales.map(loc=><details key={loc} open={loc==="bg"} className={styles.section}>
     <summary><strong>{languages[loc]}</strong></summary>
     <h2>{content[loc].title}</h2>
     <p>{content[loc].lead}</p>
     {content[loc].sections.map((section,i)=><div key={i}>
      <h3>{section.heading}</h3>
      <p>{section.body}</p>
     </div>)}
    </details>)}
   </section>
   {canPublish && parsePageContent(record?.draft) && <form action={sitePageAction} className={styles.section}>
    <input type="hidden" name="action" value="publish"/>
    <input type="hidden" name="slug" value={slug}/>
    <input type="hidden" name="version" value={version}/>
    <PendingButton>{t.publish}</PendingButton>
   </form>}
  </AdminFrame>;
 }

 if(slug==="transport"&&available&&typeof version==="number"){
  const results=await Promise.all(slotsFor("transport").map(async slot=>{
   const {data,error}=await staff.client.rpc("admin_showcase_photo",{p_action:"read",p_slot:slot,p_version:null,p_key:null});
   return {slot,data:data as PhotoState|null,error};
  }));
  const photos=Object.fromEntries(results.map(r=>[r.slot,r.data])) as Record<ShowcaseSlot,PhotoState>;
  return <AdminFrame signedIn staff={staff}>
   <Link className={styles.secondary} href="/admin/workspace/pages">{t.back}</Link>
   <h1>{pageNames[locale][slug]}</h1>
   {feedback&&<Feedback ok={feedback[0]}>{feedback[1]}</Feedback>}
   {results.some(r=>r.error||!r.data)?<Feedback>Снимките не са достъпни. Проверете миграцията за снимките.</Feedback>:
    <TransportEditor key={version} initial={content} version={version} photos={photos}
     canPublish={canPublish} hasDraft={!!parsePageContent(record?.draft)}/>}
  </AdminFrame>;
 }
 if(slug==="projects"&&available&&typeof version==="number"){
  const results=await Promise.all(slotsFor("projects").map(async slot=>{
   const {data,error}=await staff.client.rpc("admin_showcase_photo",{p_action:"read",p_slot:slot,p_version:null,p_key:null});
   return {slot,data:data as PhotoState|null,error};
  }));
  const photos=Object.fromEntries(results.map(r=>[r.slot,r.data])) as Record<ShowcaseSlot,PhotoState>;
  return <AdminFrame signedIn staff={staff}>
   <Link className={styles.secondary} href="/admin/workspace/pages">{t.back}</Link>
   <h1>{pageNames[locale][slug]}</h1>
   {feedback&&<Feedback ok={feedback[0]}>{feedback[1]}</Feedback>}
   {results.some(r=>r.error||!r.data)?<Feedback>Снимките не са достъпни. Проверете миграцията за снимките.</Feedback>:
    <ProjectsEditor key={version} initial={content} version={version} photos={photos}
     canPublish={canPublish} hasDraft={!!parsePageContent(record?.draft)}/>}
  </AdminFrame>;
 }
 if(slug==="about"&&available&&typeof version==="number"){
  const results=await Promise.all(photoSlots.map(async slot=>{
   const {data,error}=await staff.client.rpc("admin_about_photo",{p_action:"read",p_slot:slot,p_version:null,p_key:null});
   return {slot,data:data as PhotoState|null,error};
  }));
  const photos=Object.fromEntries(results.map(r=>[r.slot,r.data])) as Record<PhotoSlot,PhotoState>;
  return <AdminFrame signedIn staff={staff}>
   <Link className={styles.secondary} href="/admin/workspace/pages">{t.back}</Link>
   <h1>{pageNames[locale][slug]}</h1>
   {feedback&&<Feedback ok={feedback[0]}>{feedback[1]}</Feedback>}
   {results.some(r=>r.error||!r.data)?<Feedback>Снимките не са достъпни. Проверете миграцията за снимките.</Feedback>:
    <AboutEditor key={version} initial={content} version={version} photos={photos}
     canPublish={canPublish} hasDraft={!!parsePageContent(record?.draft)}/>}
  </AdminFrame>;
 }
 if(slug==="service"&&available&&typeof version==="number"){
  const slots=slotsFor("service");
  const results=await Promise.all(slots.map(async slot=>{
   const {data,error}=await staff.client.rpc("admin_showcase_photo",{p_action:"read",p_slot:slot,p_version:null,p_key:null});
   return {slot,data:data as PhotoState|null,error};
  }));
  const photos=Object.fromEntries(results.map(r=>[r.slot,r.data])) as Record<ShowcaseSlot,PhotoState>;
  return <AdminFrame signedIn staff={staff}>
   <Link className={styles.secondary} href="/admin/workspace/pages">{t.back}</Link>
   <h1>{pageNames[locale][slug]}</h1>
   {feedback&&<Feedback ok={feedback[0]}>{feedback[1]}</Feedback>}
   {results.some(r=>r.error||!r.data)?<Feedback>Снимките не са достъпни. Проверете миграцията за снимките.</Feedback>:
    <ServiceEditor key={version} initial={content} version={version} photos={photos}
     canPublish={canPublish} hasDraft={!!parsePageContent(record?.draft)}/>}
  </AdminFrame>;
 }
 return <AdminFrame signedIn staff={staff}>
  <Link className={styles.secondary} href="/admin/workspace/pages">{t.back}</Link>
  <h1>{pageNames[locale][slug]}</h1>
  {(slug==="service"||slug==="transport"||slug==="projects")&&<Link className={styles.secondary} href={"/admin/workspace/pages/showcase?page="+slug}>Снимки за страницата</Link>}
  {slug==="about"&&<Link className={styles.secondary} href="/admin/workspace/pages/photos">Снимки за „За нас“</Link>}
  {feedback&&<Feedback ok={feedback[0]}>{feedback[1]}</Feedback>}
  {!available?<Feedback>{t.error}</Feedback>:<>
   <p>{parsePageContent(record?.published)?t.published:t.unpublished} · v{version}</p>
   {slug==="about"&&<form action={sitePageAction} className={styles.section}>
    <input type="hidden" name="action" value="load-approved"/>
    <input type="hidden" name="slug" value={slug}/>
    <input type="hidden" name="version" value={version}/>
    <p>{locale==="bg"?"Зарежда одобрения текст и заменя текущата чернова. Публикуването е отделно.": "Loads the approved text and replaces the current draft. Publishing is separate."}</p>
    <PendingButton>{locale==="bg"?"Зареди одобрения текст":"Load approved text"}</PendingButton>
   </form>}
   <form action={sitePageAction} className={styles.form}>
    <input type="hidden" name="action" value="save"/>
    <input type="hidden" name="sectionCount" value={content[pageLocales[0]].sections.length}/>
    <input type="hidden" name="slug" value={slug}/>
    <input type="hidden" name="version" value={version}/>
    {pageLocales.map(loc=><details key={loc} open={loc==="bg"} className={styles.section}>
     <summary><strong>{languages[loc]}</strong></summary>
     <label className={styles.field}>{t.title}<input required maxLength={160} name={loc+".title"} defaultValue={content[loc].title}/></label>
     <label className={styles.field}>{t.lead}<textarea required maxLength={1200} name={loc+".lead"} defaultValue={content[loc].lead} rows={4}/></label>
     {content[loc].sections.map((section,i)=><fieldset key={i}>
      <legend>{t.section} {i+1}</legend>
      <label className={styles.field}>{t.title}<input required maxLength={160} name={loc+"."+i+".heading"} defaultValue={section.heading}/></label>
      <label className={styles.field}>{t.body}<textarea required maxLength={3000} rows={4} name={loc+"."+i+".body"} defaultValue={section.body}/></label>
     </fieldset>)}
    </details>)}
    <div className={styles.dossierSave}><PendingButton>{t.save}</PendingButton></div>
   </form>
   {canPublish&&<form action={sitePageAction} className={styles.section}>
    <input type="hidden" name="action" value="publish"/>
    <input type="hidden" name="slug" value={slug}/>
    <input type="hidden" name="version" value={version}/>
    <p>{t.saveFirst}</p>
    <button className={styles.dossierSave} disabled={!parsePageContent(record?.draft)}>{t.publish}</button>
   </form>}
  </>}
 </AdminFrame>;
}
