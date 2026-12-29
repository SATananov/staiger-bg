import {PhotoSections} from "./sections";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame} from "@/app/admin/admin-ui";
import {photoReady,photoOffice,photoGranted,photoList,photoRead,type PhotoBatch,type PhotoReview} from "@/lib/admin/photo-intake-storage";
import {IntakeForm,OfficeQueue} from "./workspace";
export const dynamic="force-dynamic";
export default async function PhotoIntake(){
 const staff=await requireStaffPage(),ready=await photoReady(),owner=staff.roles.includes("owner");
 if(!ready)return <AdminFrame signedIn staff={staff}><h1>Предложения за снимки</h1>
 <p>Частното хранилище още не е достъпно.</p>{owner&&<OfficeQueue setup/>}</AdminFrame>;
 const submit=await photoGranted(staff.userId),office=await photoOffice(staff);
 let authors:{user_id:string;display_name?:string;email?:string}[]=[];
 if(office){const r=await staff.client.rpc("admin_v3_staff_list");if(!r.error&&Array.isArray(r.data))authors=r.data;}
 const rows:unknown[]=[],grants:{id:string;enabled:boolean}[]=[]; let people:{user_id:string;display_name?:string;email?:string}[]=[];
 if(office){
  for(const name of (await photoList("queue")).filter(n=>n.endsWith(".json")&&n!=="placeholder.json").slice(-200)){
   const batch=await photoRead<PhotoBatch>("queue/"+name);
   if(!batch)continue;
   const review=await photoRead<PhotoReview>("reviews/"+batch.id+".json");
   rows.push({...batch,status:review?.status??"submitted",review_note:review?.note??""});
  }
 }
 if(owner){
  const r=await staff.client.rpc("admin_v3_staff_list");
  if(!r.error&&Array.isArray(r.data)){
   people=r.data.filter(p=>!p.disabled_at);
   for(const p of people)grants.push({id:p.user_id,enabled:await photoGranted(p.user_id)});
  }
 }
 return <AdminFrame signedIn staff={staff}><h1>Предложения за снимки</h1>
 <p>Снимки на машини от базата, дилъри и доставчици. Оригиналите остават частни до публикуване през галерията.</p>
 <PhotoSections submit={submit?<IntakeForm/>:undefined} queue={office?<OfficeQueue rows={rows} authors={authors}/>:undefined}
 access={owner?<OfficeQueue grants={grants} people={people}/>:undefined} queueCount={rows.length} gallery={office}/>
 </AdminFrame>;
}
