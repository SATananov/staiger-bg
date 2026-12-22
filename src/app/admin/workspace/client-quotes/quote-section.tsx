"use client";
import type {ReactNode,SyntheticEvent} from "react";
import styles from "./quote-workspace.module.css";

export function QuoteSection({title,children,initialOpen=false,id}:{title:string;children:ReactNode;initialOpen?:boolean;id?:string}){
 function reveal(event:SyntheticEvent<HTMLDetailsElement>){
  event.currentTarget.open=true;
  // A nested disclosure can also contain a required field.
  let parent=event.target instanceof HTMLElement?event.target.parentElement:null;
  while(parent){
   if(parent instanceof HTMLDetailsElement)parent.open=true;
   parent=parent.parentElement;
  }
 }
 return <details id={id} className={styles.disclosure} open={initialOpen||undefined} onInvalidCapture={reveal}>
  <summary>{title}</summary><div className={styles.disclosureBody}>{children}</div>
 </details>;
}
