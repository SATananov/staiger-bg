import Link from "next/link";
import type {StaffContext} from "@/lib/admin/access";
import {chooseMachineAdminPreview,normalizedMediaRole} from "./image-selection";
import {CataloguePhotoPreview} from "./catalogue-photo-preview";
import styles from "./offer-visual.module.css";

type Preview={id:string;provisional:boolean};
export async function readOfferPreviews(client:StaffContext["client"],ids:string[]):Promise<Map<string,Preview>>{
 const result=new Map<string,Preview>();
 const unique=[...new Set(ids)];
 // Keep PostgREST URLs and result sets below server limits for large calendars.
 for(let offset=0;offset<unique.length;offset+=25){
  const batch=unique.slice(offset,offset+25);
  const {data:links,error:linkError}=await client.from("machine_media").select("machine_id,media_id,is_main,sort_order")
   .in("machine_id",batch).is("deleted_at",null).order("is_main",{ascending:false}).order("sort_order").limit(250);
  if(linkError){console.warn("Machine preview links unavailable",linkError.code);continue;}
  if(!links?.length)continue;
  const assetIds=[...new Set(links.map(l=>l.media_id))];
  const byId=new Map<string,{id:string;original_filename:string|null;mime_type:string|null;review_status:string;ingest_recovery_status:string|null;processing_status:string|null;source_provenance:unknown}>();
  for(let i=0;i<assetIds.length;i+=60){
   const {data:assets,error}=await client.from("media_assets").select("id,original_filename,mime_type,review_status,ingest_recovery_status,processing_status,source_provenance").in("id",assetIds.slice(i,i+60));
   if(error){console.warn("Machine preview assets unavailable",error.code);continue;}
   for(const a of assets??[])byId.set(a.id,a);
  }
  for(const id of batch){
   const candidates=links.filter(l=>l.machine_id===id).flatMap(l=>{
    const a=byId.get(l.media_id);
    return a?[{id:a.id,isMain:l.is_main,reviewStatus:a.review_status,role:normalizedMediaRole(a.source_provenance),
     filename:a.original_filename,mimeType:a.mime_type,ingestStatus:a.ingest_recovery_status,processingStatus:a.processing_status}]:[];
   });
   const selected=chooseMachineAdminPreview(candidates);
   if(selected)result.set(id,{id:selected.image.id,provisional:selected.provisional});
  }
 }
 return result;
}

export function OfferMachineCell({machineId,title,code,model,preview}:{machineId:string;title:string;code:string;model:string;preview?:Preview}){
 const href=`/admin/workspace/machines/${machineId}`;
 return <div className={styles.machine}>
  <Link prefetch={false} className={styles.thumb} href={href} aria-label={`Отвори досието за ${title}`}>
   {preview?<CataloguePhotoPreview compact src={`/api/admin/media/${preview.id}/preview?machineId=${machineId}&variant=thumbnail`} alt={title}/>:<span className={styles.empty}>Без снимка</span>}
  </Link>
  <div><Link prefetch={false} className={styles.title} href={href}>{title}</Link><small>{code} · {model}</small>
   {preview?.provisional&&<small className={styles.provisional}>Временен преглед</small>}
  </div>
 </div>;
}
export function OfferRowActions({machineId,listingId,kind,canManage,editLabel,quoteLabel}:{machineId:string;listingId:string;kind:"sale"|"rental";canManage:boolean;editLabel:string;quoteLabel:string}){
 return <div className={styles.actions}>
  <Link className={styles.open} href={`/admin/workspace/machines/${machineId}?tab=${kind}`}>Отвори</Link>
  {canManage&&<details><summary aria-label="Още действия">⋯</summary><div className={styles.menu}>
   <Link href={`/admin/workspace/offer-revisions/${listingId}`}>{editLabel}</Link>
   <Link href={`/admin/workspace/client-quotes/new?listing=${listingId}`}>{quoteLabel}</Link>
  </div></details>}
 </div>;
}
