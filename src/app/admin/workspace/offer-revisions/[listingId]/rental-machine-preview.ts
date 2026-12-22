import type { StaffContext } from "@/lib/admin/access";
import { MACHINE_PHOTO_ROLES, isMachineBrandingCandidate, normalizedMediaRole } from "../../machines/image-selection";

export async function readRentalMachinePhoto(client: StaffContext["client"], machineId: string): Promise<{id:string;provisional:boolean}|null> {
  const {data:links,error:linkError}=await client.from("machine_media")
    .select("media_id,is_main,sort_order").eq("machine_id",machineId).is("deleted_at",null)
    .order("is_main",{ascending:false}).order("sort_order").limit(250);
  if(linkError||!links?.length)return null;
  const ids=[...new Set(links.map(l=>l.media_id))];
  const assets=new Map<string,{id:string;original_filename:string|null;mime_type:string|null;review_status:string;ingest_recovery_status:string|null;processing_status:string|null;source_provenance:unknown}>();
  for(let i=0;i<ids.length;i+=60){
    const {data,error}=await client.from("media_assets")
      .select("id,original_filename,mime_type,review_status,ingest_recovery_status,processing_status,source_provenance")
      .in("id",ids.slice(i,i+60));
    if(error)continue;
    for(const asset of data??[])assets.set(asset.id,asset);
  }
  const candidates=links.flatMap(link=>{
    const a=assets.get(link.media_id);
    if(!a)return [];
    const role=normalizedMediaRole(a.source_provenance);
    if(!MACHINE_PHOTO_ROLES.has(role)||!isMachineBrandingCandidate({
      id:a.id,isMain:!!link.is_main,reviewStatus:a.review_status,role,
      filename:a.original_filename,mimeType:a.mime_type,ingestStatus:a.ingest_recovery_status,processingStatus:a.processing_status
    }))return [];
    return [{id:a.id,approved:a.review_status==="approved",main:!!link.is_main}];
  });
  const selected=candidates.find(c=>c.approved&&c.main)??candidates.find(c=>c.approved)??candidates[0];
  return selected?{id:selected.id,provisional:!selected.approved}:null;
}
