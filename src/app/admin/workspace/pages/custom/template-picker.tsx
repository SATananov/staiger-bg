"use client";
import type {Template} from "@/lib/custom-pages/blocks";
import styles from "./template-picker.module.css";
export type Choice=Template|"blank";
const choices:{id:Choice;name:string;description:string;image?:string}[]=[
 {id:"standard",name:"Като „За нас“",description:"Голяма визия и редуващи се секции.",image:"/images/about-editorial/about-diverse-hero.webp"},
 {id:"service",name:"Като „Сервиз“",description:"Карти за услуги и контакт.",image:"/images/service-editorial/service-hero.webp"},
 {id:"gallery",name:"Като „Проекти“",description:"Голяма визия и галерия със снимки.",image:"/images/projects-editorial/project-hero.webp"},
 {id:"blank",name:"Празна страница",description:"Подреждаш блоковете сам."}
];
export function TemplatePicker({selected,onSelect}:{selected?:Template;onSelect:(c:Choice)=>void}){
 return <div className={styles.grid}>{choices.map(c=><button type="button" className={styles.card} key={c.id}
  aria-pressed={(selected??"blank")===c.id} onClick={()=>onSelect(c.id)}>
  <span className={styles.sample} data-kind={c.id} aria-hidden="true">
   <span className={styles.banner} style={c.image?{backgroundImage:'linear-gradient(90deg,#082d58cc,transparent),url("'+c.image+'")'}:undefined}/>
   <span className={styles.rows}><i/><i/><i/></span>
  </span>
  <strong>{c.name}</strong><small>{c.description}</small>
 </button>)}</div>;
}
