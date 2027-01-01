"use client";
import type {ReactNode,FormEvent} from "react";
import {stagePreviewLanguageChange} from "@/lib/admin/preview-draft-session";
export function PreviewLanguageForm({action,className,children}:{action:string;className:string;children:ReactNode}){
 const submit=(e:FormEvent<HTMLFormElement>)=>{
  if(!stagePreviewLanguageChange(action)){
   e.preventDefault();
   window.alert("Браузърът не успя да прехвърли редакциите. Проверете разрешението за локално хранилище и опитайте отново.");
  }
 };
 return <form className={className} action={action} method="get" onSubmit={submit}>{children}</form>;
}
