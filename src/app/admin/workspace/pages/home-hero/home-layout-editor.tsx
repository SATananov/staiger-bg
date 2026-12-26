"use client";
import {useState} from "react";
import {HOME_BLOCKS,homeSectionOrder,type HomeBlock} from "@/lib/site-content/home-layout";
import ui from "./home-layout.module.css";
const labels:Record<HomeBlock,string>={rentals:"Наеми",sales:"Продажби",featured:"Предложения от каталога",services:"Услуги",about:"Защо STAIGER BG"};
export function HomeLayoutEditor({content,onChange,disabled}:{content:unknown;onChange:(order:HomeBlock[])=>void;disabled:boolean}){
 const order=homeSectionOrder(content);
 const [drag,setDrag]=useState<HomeBlock|null>(null);
 function move(key:HomeBlock,to:number){
  const next=order.filter(k=>k!==key);next.splice(to,0,key);onChange(next);
 }
 return <section className={ui.panel}><h2>Подредба на началната страница</h2>
  <p>Преместете блоковете с влачене или със стрелките. Слайдерът и търсачката остават отгоре. Запазете чернова и публикувайте отдолу.</p>
  <div className={ui.diagram} aria-label="Схема на началната страница">
   <div className={ui.fixed}>Закрепени · Слайдер и търсачка</div>
   {order.map(key=><div className={ui.band} key={key}>{labels[key]}</div>)}
  </div>
  <ol className={ui.list}>{order.map((key,i)=><li key={key} draggable={!disabled}
   onDragStart={e=>{setDrag(key);e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",key);}}
   onDragEnd={()=>setDrag(null)} onDragOver={e=>{if(drag&&!disabled)e.preventDefault();}}
   onDrop={e=>{e.preventDefault();if(drag&&!disabled)move(drag,i);setDrag(null);}}>
   <span className={ui.handle} aria-hidden="true">⠿</span><strong>{i+1}. {labels[key]}</strong>
   <div><button type="button" disabled={disabled||i===0} onClick={()=>move(key,i-1)} aria-label={"Нагоре · "+labels[key]}>↑</button>
   <button type="button" disabled={disabled||i===order.length-1} onClick={()=>move(key,i+1)} aria-label={"Надолу · "+labels[key]}>↓</button></div>
  </li>)}</ol>
  <button type="button" disabled={disabled} onClick={()=>onChange([...HOME_BLOCKS])}>Върни началния ред</button>
 </section>;
}
