import type {StaffContext} from "@/lib/admin/access";
import {MACHINE_PHOTO_ROLES,isMachineBrandingCandidate,normalizedMediaRole} from "../../machines/image-selection";

export type QuoteListingOption = {id:string;machineId:string;code:string;kind:string;model:string|null;photoId:string|null};

export async function quoteListingOptions(client:StaffContext["client"], listings:{id:string;listing_code:string;kind:string;machine_id:string}[]):Promise<QuoteListingOption[]> {
 const ids=[...new Set(listings.map(l=>l.machine_id))];
 if(!ids.length)return [];
 const models=new Map<string,string|null>();
 const photos=new Map<string,string>();
 for(let i=0;i<ids.length;i+=20){
  const batch=ids.slice(i,i+20);
  const [machines,links]=await Promise.all([
   client.from("machines").select("id,model").in("id",batch),
   client.from("machine_media").select("machine_id,media_id,is_main,sort_order").in("machine_id",batch).is("deleted_at",null).order("is_main",{ascending:false}).order("sort_order").limit(500)
  ]);
  for(const m of machines.data??[])models.set(m.id,m.model);
  const mediaIds=[...new Set((links.data??[]).map(l=>l.media_id))];
  const assets=new Map<string,{id:string;original_filename:string|null;mime_type:string|null;review_status:string;ingest_recovery_status:string|null;processing_status:string|null;source_provenance:unknown}>();
  for(let j=0;j<mediaIds.length;j+=60){
   const {data}=await client.from("media_assets").select("id,original_filename,mime_type,review_status,ingest_recovery_status,processing_status,source_provenance").in("id",mediaIds.slice(j,j+60));
   for(const a of data??[])assets.set(a.id,a);
  }
  for(const id of batch){
   const candidates=(links.data??[]).filter(l=>l.machine_id===id).flatMap(l=>{
    const a=assets.get(l.media_id); if(!a)return [];
    const role=normalizedMediaRole(a.source_provenance);
    if(!MACHINE_PHOTO_ROLES.has(role)||!isMachineBrandingCandidate({id:a.id,isMain:!!l.is_main,reviewStatus:a.review_status,role,filename:a.original_filename,mimeType:a.mime_type,ingestStatus:a.ingest_recovery_status,processingStatus:a.processing_status}))return [];
    return [{id:a.id,approved:a.review_status==="approved",main:!!l.is_main}];
   });
   const photo=candidates.find(c=>c.approved&&c.main)??candidates.find(c=>c.approved)??candidates[0];
   if(photo)photos.set(id,photo.id);
  }
 }
 return listings.map(l=>({id:l.id,code:l.listing_code,kind:l.kind,model:models.get(l.machine_id)??null,photoId:photos.get(l.machine_id)??null,machineId:l.machine_id}));
}
