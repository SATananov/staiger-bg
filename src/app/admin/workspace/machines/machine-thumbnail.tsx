import Link from "next/link";
import {CataloguePhotoPreview} from "./catalogue-photo-preview";
import styles from "./machine-thumbnail.module.css";
export type MachinePreview={id:string;machineId:string;provisional:boolean};
export function MachineThumbnail({preview,label,link=false}:{preview?:MachinePreview;label:string;link?:boolean}){
 const content=preview?<CataloguePhotoPreview compact src={`/api/admin/media/${preview.id}/preview?machineId=${preview.machineId}&variant=thumbnail`} alt={label}/>:
  <span className={styles.empty} aria-label="Няма снимка"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 3 3 4-5 5 7"/></svg></span>;
 return link?<Link className={styles.thumb} href={`/admin/workspace/machines/${preview?.machineId??""}`} aria-label={`Отвори досието за ${label}`}>{content}</Link>:<span className={styles.thumb}>{content}</span>;
}
