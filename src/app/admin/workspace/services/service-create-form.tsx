"use client";
import type {ReactNode,FormEvent} from "react";
import ui from "./service.module.css";

export function ServiceCreateForm({action,children}:{
 action:(form:FormData)=>Promise<void>;children:ReactNode
}){
 function validate(event:FormEvent<HTMLFormElement>){
  const form=event.currentTarget;
  const description=form.elements.namedItem("symptoms");
  const data=new FormData(form);
  let checks:unknown=[];
  try{checks=JSON.parse(String(data.get("checklist")||"[]"));}catch{checks=[];}
  if(description instanceof HTMLTextAreaElement){
   description.setCustomValidity(
    !description.value.trim()&&!(Array.isArray(checks)&&checks.length)
     ?"Въведете описание или добавете поне една дейност.":""
   );
   if(!description.checkValidity()){
    event.preventDefault();
    description.closest("details")?.setAttribute("open","");
    description.reportValidity();
   }
  }
 }
 return <form action={action} className={ui.stack} onSubmit={validate}
  onInput={e=>{
   const target=e.target;
   if(target instanceof HTMLTextAreaElement)target.setCustomValidity("");
  }}
  onInvalidCapture={e=>{
   const target=e.target;
   if(target instanceof HTMLElement)target.closest("details")?.setAttribute("open","");
  }}>
  <p className={ui.muted}>* Задължително поле</p>
  {children}
 </form>;
}