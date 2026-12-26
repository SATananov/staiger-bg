"use client";
import {useRef,type PointerEvent,type KeyboardEvent} from "react";
import styles from "./sidebar-resize.module.css";

const key="staiger-admin-sidebar-width";
export const defaultSidebarWidth=300;
const min=160,max=480;
const clamp=(n:number)=>Math.round(Math.max(min,Math.min(max,n)));
export function readSidebarWidth(){
 try{
  const value=window.localStorage.getItem(key);
  return value&&Number.isFinite(Number(value))?clamp(Number(value)):defaultSidebarWidth;
 }catch{return defaultSidebarWidth;}
}
function persist(n:number){try{window.localStorage.setItem(key,String(n));}catch{/* Optional preference. */}}
export function SidebarResize({width,onWidthChange}:{width:number;onWidthChange:(n:number)=>void}){
 const drag=useRef<{id:number;x:number;width:number;latest:number}|null>(null);
 function start(e:PointerEvent<HTMLDivElement>){
  if(e.button!==0)return;
  e.preventDefault();
  drag.current={id:e.pointerId,x:e.clientX,width,latest:width};
  e.currentTarget.setPointerCapture(e.pointerId);
  document.body.classList.add("staiger-sidebar-dragging");
 }
 function move(e:PointerEvent<HTMLDivElement>){
  const d=drag.current;
  if(!d||d.id!==e.pointerId)return;
  d.latest=clamp(d.width+e.clientX-d.x);
  onWidthChange(d.latest);
 }
 function end(){
  if(!drag.current)return;
  persist(drag.current.latest);
  drag.current=null;
  document.body.classList.remove("staiger-sidebar-dragging");
 }
 function keyboard(e:KeyboardEvent<HTMLDivElement>){
  let next:number;
  switch(e.key){
   case "ArrowLeft":next=width-16;break;
   case "ArrowRight":next=width+16;break;
   case "Home":next=min;break;
   case "End":next=max;break;
   default:return;
  }
  e.preventDefault();next=clamp(next);onWidthChange(next);persist(next);
 }
 return <div className={styles.handle} data-sidebar-resize role="separator" tabIndex={0}
  aria-label="Ширина на лявото меню" aria-orientation="vertical"
  aria-valuemin={min} aria-valuemax={max} aria-valuenow={width}
  title="Плъзнете за промяна на ширината. Двойно щракване за начална ширина."
  onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
  onLostPointerCapture={end} onKeyDown={keyboard}
  onDoubleClick={()=>{onWidthChange(defaultSidebarWidth);persist(defaultSidebarWidth);}}>
  <span aria-hidden="true"/>
 </div>;
}
