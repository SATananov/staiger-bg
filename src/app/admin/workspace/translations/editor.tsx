"use client";
import {useEffect,useLayoutEffect,useRef,useState,type TextareaHTMLAttributes} from "react";
import {pageLocales,type PageContent,type PageLocale,type PageSlug} from "@/lib/site-content/model";
import {translationAction} from "./actions";
import styles from "./editor.module.css";
const names={bg:"Български",en:"Английски",el:"Гръцки",sr:"Сръбски"};
function TextField(props:TextareaHTMLAttributes<HTMLTextAreaElement>){
 const ref=useRef<HTMLTextAreaElement>(null);
 useLayoutEffect(()=>{
  const el=ref.current;
  if(!el)return;
  const resize=()=>{el.style.height="auto";el.style.height=el.scrollHeight+2+"px";};
  resize();window.addEventListener("resize",resize);
  return ()=>window.removeEventListener("resize",resize);
 },[props.value]);
 return <textarea {...props} ref={ref} rows={2}/>;
}
export function TranslationEditor({initial,slug,lang,version,hasDraft,canPublish,canEdit}:{canEdit:boolean;initial:PageContent;slug:PageSlug;lang:PageLocale;version:number;hasDraft:boolean;canPublish:boolean}){
 const [locale,setLocale]=useState(lang);
 const [content,setContent]=useState(initial);
 const [open,setOpen]=useState<number[]>([]);
 const [reviewed,setReviewed]=useState<Partial<Record<PageLocale,number[]>>>({});
 const submitting=useRef(false);
 const dirty=JSON.stringify(content)!==JSON.stringify(initial);
 const count=content[locale].sections.length;
 const marks=reviewed[locale]??[];
 useEffect(()=>{
  if(!dirty)return;
  const unload=(e:BeforeUnloadEvent)=>{if(!submitting.current){e.preventDefault();e.returnValue="";}};
  const click=(e:MouseEvent)=>{
   const a=(e.target as Element).closest("a[href]");
   if(!(a instanceof HTMLAnchorElement)||a.target==="_blank"||e.ctrlKey||e.metaKey||e.shiftKey)return;
   if(!window.confirm("Имате незапазени промени. Да напуснете ли страницата?")){e.preventDefault();e.stopPropagation();}
   else submitting.current=true;
  };
  window.addEventListener("beforeunload",unload);document.addEventListener("click",click,true);
  return ()=>{window.removeEventListener("beforeunload",unload);document.removeEventListener("click",click,true);};
 },[dirty]);
 const update=(field:"title"|"lead",value:string)=>setContent(c=>({...c,[locale]:{...c[locale],[field]:value}}));
 const section=(i:number,field:"heading"|"body",value:string)=>{
  setContent(c=>({...c,[locale]:{...c[locale],sections:c[locale].sections.map((s,j)=>j===i?{...s,[field]:value}:s)}}));
  setReviewed(r=>({...r,[locale]:(r[locale]??[]).filter(n=>n!==i)}));
 };
 const toggle=(i:number)=>setOpen(v=>v.includes(i)?v.filter(n=>n!==i):[...v,i]);
 const review=(i:number)=>setReviewed(r=>({...r,[locale]:(r[locale]??[]).includes(i)?(r[locale]??[]).filter(n=>n!==i):[...(r[locale]??[]),i]}));
 return <div>
 <div className={styles.links} aria-label="Език">{pageLocales.map(l=><button type="button" aria-pressed={l===locale} key={l} className={l===locale?styles.active:styles.link} onClick={()=>{setLocale(l);setOpen([]);}}>{names[l]}</button>)}</div>
 <form action={translationAction} className={styles.form} onSubmit={()=>{submitting.current=true;}}>
 <input type="hidden" name="slug" value={slug}/><input type="hidden" name="version" value={version}/>
 <input type="hidden" name="lang" value={locale}/><input type="hidden" name="content" value={JSON.stringify(content)}/>
 <div className={styles.toolbar}>
 <div><strong>{names[locale]}</strong><small>Версия {version} · {dirty?"Незапазени промени":hasDraft?"Запазена чернова":"Без чернова"}</small></div>
 <div className={styles.links}>{canEdit&&<button className={styles.active} name="action" value="save">Запази чернова</button>}
 {canPublish&&<button className={styles.link} formNoValidate name="action" value="publish" disabled={dirty||!hasDraft}
 onClick={e=>{if(!window.confirm("Публикуване на цялата запазена страница на всички езици?"))e.preventDefault();}}>Публикувай</button>}</div>
 </div>
 <fieldset disabled={!canEdit} style={{border:0,padding:0,margin:0,minWidth:0}}>
 <div className={styles.grid}><strong>Български · Справка</strong><strong>{names[locale]} · Редакция</strong></div>
 {(["title","lead"] as const).map(f=><div className={styles.grid} key={f}>
 <div className={styles.source}><small>{f==="title"?"Заглавие":"Въведение"}</small><p>{content.bg[f]}</p></div>
 <label>{f==="title"?"Заглавие":"Въведение"}<TextField maxLength={f==="title"?160:1200} value={content[locale][f]} onChange={e=>update(f,e.target.value)}/></label>
 </div>)}
 <div className={styles.sectionBar}><div><h2>Раздели</h2><small>Прегледани в тази сесия · {marks.length} от {count}</small></div>
 <button type="button" className={styles.link} onClick={()=>setOpen(open.length===count?[]:Array.from({length:count},(_,i)=>i))}>{open.length===count?"Свий всички":"Разгъни всички"}</button></div>
 {content[locale].sections.map((s,i)=><section className={styles.block} key={i}>
 <button type="button" className={styles.summary} aria-expanded={open.includes(i)} onClick={()=>toggle(i)}>
 <span>{open.includes(i)?"▾":"▸"} {content.bg.sections[i]?.heading||"Раздел "+(i+1)}</span><small>{marks.includes(i)?"Прегледан":(i+1)+" / "+count}</small></button>
 {open.includes(i)&&<div className={styles.inner}>
 <div className={styles.grid}><div className={styles.source}><strong>{content.bg.sections[i]?.heading}</strong><p>{content.bg.sections[i]?.body}</p></div>
 <div><label>Заглавие<TextField maxLength={160} value={s.heading} onChange={e=>section(i,"heading",e.target.value)}/></label>
 <label>Текст<TextField maxLength={3000} value={s.body} onChange={e=>section(i,"body",e.target.value)}/></label></div></div>
 <div className={styles.links}>
 <button type="button" className={styles.link} disabled={i===0} onClick={()=>setOpen([i-1])}>← Предишен</button>
 <button type="button" className={styles.link} onClick={()=>review(i)}>{marks.includes(i)?"Отмени прегледа":"Отбележи като прегледан"}</button>
 <button type="button" className={styles.link} disabled={i===count-1} onClick={()=>setOpen([i+1])}>Следващ →</button>
 </div></div>}
 </section>)}
 </fieldset>
 <p>Публикуването обхваща цялата страница и всички езици. Запазете промените първо.</p>
 </form></div>
}
