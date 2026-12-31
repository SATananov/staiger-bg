"use client";
import {useEffect,useRef,type ReactNode} from "react";
import {useRouter} from "next/navigation";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";

export function RequestPreview({id,title,backUrl,replyOnly,children}:{id:string;title:string;backUrl:string;replyOnly:boolean;children:ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const router=useRouter();
 useEffect(()=>{
  if(replyOnly||!dialog.current)return;
  trigger.current?.focus({preventScroll:true});
  openFloatingDialog(dialog.current);
 },[replyOnly,title]);
 useEffect(()=>{
  if(replyOnly||!dialog.current)return;
  const onClick=(event:MouseEvent)=>{
   if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
   const link=event.target instanceof Element?event.target.closest<HTMLAnchorElement>("a[href]"):null;
   if(!link||link.target==="_blank")return;
   const url=new URL(link.href,location.href);
   if(url.origin!==location.origin||url.pathname!==location.pathname)return;
   const current=new URL(location.href);
   if(!current.searchParams.get("id")||url.searchParams.get("id")!==current.searchParams.get("id")||url.searchParams.has("reply"))return;
   if(!dialog.current)return;
   openFloatingDialog(dialog.current);
  };
  document.addEventListener("click",onClick,true);
  return()=>document.removeEventListener("click",onClick,true);
 },[replyOnly]);
 if(replyOnly)return <>{children}</>;
 return <>
  <button type="button" ref={trigger} tabIndex={-1} aria-hidden="true"
   style={{position:"fixed",width:1,height:1,overflow:"hidden",opacity:0,pointerEvents:"none"}}
   onClick={()=>openFloatingDialog(dialog.current)}>{title}</button>
  <dialog data-rental-window-id={id} data-rental-window-kind="preview" data-admin-window-id={`rental-preview:${id}`} data-admin-window-scroll="true" ref={dialog} aria-label={title} onClose={()=>router.replace(backUrl,{scroll:false})}>
   <div className="admin-window-content">{children}</div>
  </dialog>
 </>;
}
