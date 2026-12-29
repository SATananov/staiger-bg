import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {photoOffice,photoRead,photoUuid,type PhotoBatch,type PhotoReview} from "@/lib/admin/photo-intake-storage";
import {machineAllowed} from "@/app/admin/staff/machine-access-check";
import {AdminFrame} from "@/app/admin/admin-ui";
import {redirect} from "next/navigation";
import {ProposalTransfer} from "./transfer";
import ui from "../../polish.module.css";

export const dynamic="force-dynamic";
export default async function Review({params,searchParams}:{params:Promise<{batchId:string}>;searchParams:Promise<{q?:string;machine?:string}>}){
 const staff=await requireStaffPage("content:draft");
 if(!await photoOffice(staff)||!await machineAllowed(staff,"media")||!await machineAllowed(staff,"read"))redirect("/admin/denied");
 const {batchId}=await params,p=await searchParams;
 if(!photoUuid.test(batchId))redirect("/admin/workspace/photo-intake");
 const batch=await photoRead<PhotoBatch>("queue/"+batchId+".json");
 const review=await photoRead<PhotoReview>("reviews/"+batchId+".json");
 if(!batch)redirect("/admin/workspace/photo-intake");
 const q=(p.q??"").replace(/[^\p{L}\p{N} _-]/gu,"").trim().slice(0,80);
 const machineId=p.machine&&photoUuid.test(p.machine)?p.machine:"";
 let query=staff.client.from("machines").select("id,catalog_number,model,publication_status").is("deleted_at",null).order("catalog_number").limit(30);
 if(q)query=query.or(`catalog_number.ilike.%${q}%,model.ilike.%${q}%`);
 const [list,selected]=await Promise.all([query,machineId?staff.client.from("machines").select("id,catalog_number,model,publication_status").eq("id",machineId).is("deleted_at",null).maybeSingle():Promise.resolve({data:null,error:null})]);
 const machine=selected.data;
 const canCreate=await machineAllowed(staff,"create");
 return <AdminFrame signedIn staff={staff}><section className={ui.card}>
 <div className={ui.heading}><div><span className={ui.eyebrow}>ПРЕДЛОЖЕНИЕ</span><h1>{batch.reference}</h1></div>
 <Link className={ui.secondary} href="/admin/workspace/photo-intake">Към предложенията</Link></div>
 <p>{batch.note||"Прегледайте снимките и изберете машинно досие."}</p>
 {review?<p>Предложението вече е обработено. {review.machineId&&photoUuid.test(review.machineId)&&<Link href={`/admin/workspace/machines/${review.machineId}?tab=gallery`}>Отвори галерията</Link>}</p>:<>
 <h2>1. Избери машина</h2>
 <form className={ui.filters}><label>Номер или модел<input name="q" defaultValue={q} placeholder="Търси в каталога"/></label><button className={ui.secondary}>Търси</button></form>
 {list.error?<p role="alert">Каталогът не е достъпен.</p>:<div className={ui.list}>{(list.data??[]).map(m=><div className={ui.accessRow} key={m.id}><span>{m.catalog_number} · {m.model||"Без модел"} · {m.publication_status==="draft"?"Чернова":"Публикувана"}</span><Link className={ui.secondary} href={`?machine=${m.id}`}>Избери</Link></div>)}</div>}
 {canCreate&&<Link className={ui.primary} href={`/admin/workspace/machines/new?photoBatch=${batchId}`}>Създай нова машина</Link>}
 {machine&&<><h2>2. Снимки · {machine.catalog_number}</h2>
 {machine.publication_status==="draft"?<ProposalTransfer batchId={batchId} count={Math.min(10,batch.count??0)} machineId={machine.id}/>:<p>Публикуваното досие изисква одобрена редакция на медията. Качването към него е блокирано. <Link href={`/admin/workspace/machines/${machine.id}?tab=gallery`}>Отвори галерията</Link></p>}
 </>}
 </>}
 </section></AdminFrame>;
}
