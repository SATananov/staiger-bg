"use client";
import Image from "next/image";
import {useRef,useState,type ReactNode} from "react";
import {PendingButton} from "../staff/pending-button";
import styles from "../admin.module.css";

type Kind="avatar"|"logo";
const allowed=["image/jpeg","image/png","image/webp"];
const maxInput=15*1024*1024;
const maxPixels=32000000;

async function normalize(file:File,kind:Kind):Promise<{file:File;preview:string}>{
  if(!allowed.includes(file.type)||file.size<1||file.size>maxInput)throw new Error("format");
  const bitmap=await createImageBitmap(file);
  try{
    if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>maxPixels)throw new Error("dimensions");
    const canvas=document.createElement("canvas");
    const width=kind==="avatar"?256:600,height=kind==="avatar"?256:240;
    canvas.width=width;canvas.height=height;
    const context=canvas.getContext("2d");
    if(!context)throw new Error("canvas");
    const scale=kind==="avatar"?Math.max(width/bitmap.width,height/bitmap.height):Math.min(1,width/bitmap.width,height/bitmap.height);
    const w=bitmap.width*scale,h=bitmap.height*scale;
    context.drawImage(bitmap,(width-w)/2,(height-h)/2,w,h);
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/webp",0.82));
    // The existing server action body limit is not increased.
    if(!blob||blob.type!=="image/webp"||blob.size>700000)throw new Error("encode");
    return {file:new File([blob],kind+".webp",{type:"image/webp"}),preview:canvas.toDataURL("image/webp",0.82)};
  }finally{bitmap.close();}
}
export function NormalizedImageForm({kind,action,children,hint}:{kind:Kind;hint?:string;action:(form:FormData)=>Promise<void>;children:ReactNode}){
  const picker=useRef<HTMLInputElement>(null),upload=useRef<HTMLInputElement>(null);
  const [preview,setPreview]=useState<string|null>(null);
  const [name,setName]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function select(file:File|undefined){
    if(!file)return;
    setBusy(true);setError("");setName("");setPreview(null);
    if(upload.current)upload.current.value="";
    try{
      const normalized=await normalize(file,kind);
      if(!upload.current)throw new Error("input");
      const transfer=new DataTransfer();
      transfer.items.add(normalized.file);upload.current.files=transfer.files;
      setPreview(normalized.preview);setName(file.name);
    }catch{setError("Изберете валидно изображение JPG, PNG или WebP до 15 MB и 32 мегапиксела.");}
    finally{setBusy(false);}
  }
  return <form action={action} className={styles.form} onReset={()=>{setPreview(null);setName("");setError("");}}>
    {children}
    <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value="";void select(file);}}/>
    <input ref={upload} type="file" name="image" hidden/>
    <div className={kind==="avatar"?styles.field:undefined}>
    {kind==="avatar"&&<span className={styles.imageFieldLabel}>Изображение</span>}
    <div className={styles.imagePickerLine}>
      <button type="button" className={styles.secondary} disabled={busy} onClick={()=>picker.current?.click()}>{busy?"Обработване…":kind==="avatar"?"Избери снимка":"Избери лого"}</button>
      <span className={styles.muted} role="status">{name||(kind==="avatar"?"Няма избрана снимка":"Няма избрано лого")}</span>
    </div>
    </div>
    {error&&<p role="alert" className={styles.notice}>{error}</p>}
    {hint&&<p className={styles.muted}>{hint}</p>}
    {preview&&<div className={`${styles.imagePickerPreview} ${kind==="avatar"?styles.avatarPreview:""}`}><Image src={preview} width={kind==="avatar"?96:240} height={96} alt={kind==="avatar"?"Преглед на избраната снимка":"Преглед на избраното лого"} unoptimized/></div>}
    <div className={styles.dossierSave}><PendingButton disabled={!preview||busy}>{kind==="avatar"?"Запази снимката":"Запази логото"}</PendingButton></div>
  </form>;
}
