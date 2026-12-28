import {requireMachineAccess} from "@/app/admin/staff/machine-access-check";
import dossierUi from "../../dossier-ux.module.css";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,adminStyles as styles} from "@/app/admin/admin-ui";
import {AdminText} from "@/lib/admin/admin-locale-context";
import {AccordionEditor} from "./accordion-editor";

type TextItem={kind:"machine"|"listing";id:string;locale:string;title:string;description:string};
type Revision={base_version:number;current_version:number;version:number;payload:TextItem[];history:{state:string;by:string;at:string}[]};
function parseRevision(raw:unknown):Revision|null {
 if(!raw||typeof raw!=="object") return null;
 const r=raw as Revision;
 if(!Number.isSafeInteger(r.base_version)||!Number.isSafeInteger(r.current_version)||!Number.isSafeInteger(r.version)
    ||!Array.isArray(r.payload)||!Array.isArray(r.history)||r.payload.length>100) return null;
 if(!r.payload.every(i=>i&&["machine","listing"].includes(i.kind)&&typeof i.id==="string"&&typeof i.locale==="string"&&typeof i.title==="string"&&typeof i.description==="string")) return null;
 return r;
}
export default async function RevisionPage({params,searchParams}:{params:Promise<{machineId:string}>;searchParams:Promise<{error?:string;saved?:string}>}){
 const staff=await requireStaffPage("content:publish");
 await requireMachineAccess(staff,"publish");
 if(!staff.roles.some(r=>r==="owner"||r==="admin")) notFound();
 const {machineId}=await params;
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(machineId)) notFound();
 const {error:notice,saved}=await searchParams;
 const result=await staff.client.rpc("admin_v87_machine_text_revision",{p_machine:machineId,p_action:"read",p_version:null,p_payload:null});
 const revision=parseRevision(result.data);
 const owner=staff.roles.includes("owner");
 const stale=revision&&revision.base_version!==revision.current_version;
 const textIds=(revision?.payload??[]).filter(i=>i.kind==="listing").map(i=>i.id);
 const {data:links}=textIds.length?await staff.client.from("listing_translations").select("id,listing_id").in("id",textIds):{data:[]};
 const listingIds=[...new Set((links??[]).map(row=>row.listing_id))];
 const {data:offers}=listingIds.length?await staff.client.from("listings").select("id,kind").in("id",listingIds):{data:[]};
 const kinds=new Map((offers??[]).map(row=>[row.id,row.kind]));
 const offerKinds:Record<string,string>=Object.fromEntries((links??[]).map(row=>[row.id,kinds.get(row.listing_id)??""]));

 return <AdminFrame signedIn staff={{email:staff.email,roles:staff.roles}}>
   <div className={styles.dossierSurface+" "+dossierUi.surface}>
   <Link href={`/admin/workspace/machines/${machineId}`} className={styles.secondary}><AdminText text="Назад към досието"/></Link>
   <h1><AdminText text="Редакция на публикувани текстове"/></h1>
   <p><AdminText text="Черновата остава в администрацията до публикуване от собственик."/></p>
   {!revision||result.error?<p role="alert"><AdminText text="Редакцията не е достъпна. Проверете миграцията и правата."/></p>:<>
     {notice&&<p role="alert"><AdminText text="Промяната не беше записана. Обновете страницата и проверете данните."/></p>}
     {saved&&<p role="status"><AdminText text="Действието е изпълнено."/></p>}
     {stale&&<p role="alert"><AdminText text="Публикуваното досие е променено. Откажете черновата и започнете отново."/></p>}
     <AccordionEditor key={`${machineId}:${revision.version}:${revision.current_version}`}
       machineId={machineId} initial={revision.payload} version={revision.version} baseVersion={revision.base_version}
       stale={Boolean(stale)} owner={owner} offerKinds={offerKinds}/>
     <h2><AdminText text="История"/></h2>
     <ul>{revision.history.map((h,i)=><li key={i}>{h.state==="published"?<AdminText text="Публикувана"/>:<AdminText text="Отказана"/>} · {h.at} · {h.by}</li>)}</ul>
   </>}
   </div>
 </AdminFrame>;
}
