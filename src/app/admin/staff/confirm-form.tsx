"use client";
import {useRef,type ReactNode} from "react";
import {confirmAction} from "@/lib/admin/confirm-action";
export function ConfirmForm({action,message,children}:{action:(data:FormData)=>Promise<void>;message:string;children:ReactNode}){
 const approved=useRef(false);
 return <form action={action} onSubmit={async event=>{
  if(approved.current){approved.current=false;return;}
  event.preventDefault();const form=event.currentTarget,submitter=(event.nativeEvent as SubmitEvent).submitter;
  if(await confirmAction(message)){approved.current=true;form.requestSubmit(submitter instanceof HTMLElement?submitter:undefined);}
 }}>{children}</form>;
}
