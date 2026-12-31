import {inquiriesAllowed,requireInquiriesAccess} from "@/app/admin/staff/inquiries-access-check";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {listingUuid} from "@/lib/rental-requests/model";
import {AdminFrame} from "@/app/admin/admin-ui";
import {saveInquiry} from "./actions";
import {randomUUID} from "node:crypto";
import {ReplyForm} from "./reply-form";
import styles from "./inquiries.module.css";
export const dynamic="force-dynamic";
const statuses={new:"Ново",processing:"В обработка",answered:"Отговорено",closed:"Приключено"};
const kinds={sales:"Продажби",transport:"Транспорт"};
type Status=keyof typeof statuses;
type Kind=keyof typeof kinds;
type Payload={name:string;email:string;phone:string;locale:string;pickup?:string;delivery?:string;load?:string;weight?:string;dimensions?:string;date?:string;notes?:string};
type Event={id:string;status:Status;note:string;created_at:string};
type Row={id:string;number:number|string;kind:Kind;payload:Payload;created_at:string;listing_code:string|null;status:Status;version:number;events?:Event[]};
const base="/admin/workspace/inquiries";
const date=(v:string)=>new Intl.DateTimeFormat("bg-BG",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Sofia"}).format(new Date(v));
const greetings:Record<string,string>={bg:"Здравейте",en:"Hello",el:"Καλημέρα",sr:"Поштовани"};
const thanks:Record<string,string>={bg:"Благодарим за запитването към STAIGER BG.",en:"Thank you for your enquiry to STAIGER BG.",el:"Ευχαριστούμε για το αίτημά σας προς τη STAIGER BG.",sr:"Хвала на упиту упућеном компанији STAIGER BG."};
type Search={id?:string;status?:string;kind?:string;q?:string;offset?:string;result?:string};
export default async function Inquiries({searchParams}:{searchParams:Promise<Search>}){
 const staff=await requireStaffPage("customers:manage");
 await requireInquiriesAccess(staff);
 const [canProcess,canReply,canSend]=await Promise.all([inquiriesAllowed(staff,"process"),inquiriesAllowed(staff,"reply"),inquiriesAllowed(staff,"send")]);
 const p=await searchParams;
 const status=p.status&&Object.hasOwn(statuses,p.status)?p.status:"all";
 const kind=p.kind&&Object.hasOwn(kinds,p.kind)?p.kind:"all";
 const q=(p.q??"").trim().slice(0,100);
 const offset=Math.min(100000,Math.max(0,Math.floor(Number(p.offset)||0)));
 const list=await staff.client.rpc("admin_business_inquiries",{p_action:"list",p_id:null,p_data:{status,kind,query:q,offset}});
 const data=list.data as {rows:Row[];total:number}|null;
 const rows=data?.rows??[];
 const id=listingUuid.test(p.id??"")?p.id!:rows[0]?.id;
 const detail=id?await staff.client.rpc("admin_business_inquiries",{p_action:"read",p_id:id,p_data:{}}):null;
 const row=detail?.data as Row|null|undefined;
 const href=(changes:Record<string,string>)=>base+"?"+new URLSearchParams({status,kind,q,offset:String(offset),...changes});
 const messages:Record<string,string>={saved:"Промените са запазени.",conflict:"Друг служител е променил запитването. Презаредете го.",invalid:"Проверете въведените данни.",error:"Записът не успя.",queued:"Отговорът е добавен в опашката за изпращане.",draftSaved:"Черновата е запазена.",replyInvalid:"Проверете темата, текста и имейла.",replyConflict:"Има по-нова чернова. Презаредете запитването.",replyError:"Отговорът не е запазен."};
 const payload=row?.payload;
 const email=payload?.email&&/^[^\s@<>?,;:#]+@[^\s@<>?,;:#]+\.[^\s@<>?,;:#]+$/.test(payload.email)?payload.email:"";
 const language=payload?.locale??"bg";
 type Reply={id:string;subject:string;body:string;recipient:string;author_email:string;status:string;delivery_status:string;version:number;created_at:string;updated_at:string;error_code:string|null};
 const replyData=row?await staff.client.rpc("admin_business_replies",{p_action:"read",p_enquiry:row.id,p_id:null,p_data:{}}):null;
 const replies=(Array.isArray(replyData?.data)?replyData.data:[]) as Reply[];
 const draft=replies.find(r=>r.status==="draft");
 const history=replies.filter(r=>r.status!=="draft");
 const replyStatus:Record<string,string>={pending:"В опашката",processing:"Обработва се",accepted:"Приет от услугата",delivered:"Доставен",bounced:"Отказан от получателя",complained:"Сигнал за нежелана поща",failed:"Неуспешен"};
 const token=randomUUID();
 const subject="STAIGER BG · #"+(row?.number??"");
 const body=(greetings[language]??greetings.bg)+",\n\n"+(thanks[language]??thanks.bg)+"\n\n\nSTAIGER BG";
 return <AdminFrame signedIn staff={staff}><div className={styles.wrap}>
 <header className={styles.heading}><div><small>УЕБСАЙТ</small><h1>Клиентски запитвания</h1><p>Продажби и транспорт от публичния сайт.</p></div><span className={styles.badge}>{data?.total??"—"} резултата</span></header>
 <nav className={styles.quick} aria-label="Свързани заявки">
 <span>Бърз достъп</span>
 <Link className={styles.current} href={base} aria-current="page">Продажби и транспорт</Link>
 <Link className={styles.secondary} href="/admin/workspace/rental-requests">Заявки за наем ↗</Link>
 <Link className={styles.secondary} href="/admin/workspace/services/requests">Сервизни заявки ↗</Link>
 </nav>
 {p.result&&messages[p.result]&&<p role="status" className={styles.notice}>{messages[p.result]}</p>}
 <div className={styles.filterBox}>
 <div className={styles.filterTitle}><h2>Намери запитване</h2><small>Търсене и филтри</small></div>
 <form className={styles.filters} method="get">
 <label>Търси клиент<input name="q" defaultValue={q} placeholder="Име, телефон, имейл или номер"/></label>
 <label>Статус<select name="status" defaultValue={status}><option value="all">Всички статуси</option>{Object.entries(statuses).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
 <label>Източник<select name="kind" defaultValue={kind}><option value="all">Всички</option>{Object.entries(kinds).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
 <button className={styles.secondary}>Филтрирай</button><Link className={styles.secondary} href={base}>Изчисти</Link>
 </form>
 <nav className={styles.chips} aria-label="Филтър по статус">
 {[["all","Всички"],...Object.entries(statuses)].map(([v,n])=><Link key={v} href={href({status:v,offset:"0"})} className={status===v?styles.current:styles.chip} aria-current={status===v?"true":undefined}>{n}</Link>)}
 </nav></div>
 {list.error?<p role="alert" className={styles.notice}>Запитванията не са достъпни. Проверете миграцията и правата.</p>:
 <div className={styles.layout}>
 <section className={styles.panel}><h2>Входящи</h2>
 {rows.length===0&&<div className={styles.empty}>
 <div className={styles.emptyIcon} aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5h18v14H3z"/><path d="m3 6 9 7 9-7"/></svg></div>
 <strong>Няма намерени запитвания</strong>
 <p>{q||status!=="all"||kind!=="all"?"Променете филтрите или покажете всички запитвания.":"Новите запитвания за продажби и транспорт ще се появят тук."}</p>
 {(q||status!=="all"||kind!=="all")&&<Link className={styles.secondary} href={base}>Покажи всички</Link>}
 </div>}
 <div className={styles.rows}>{rows.map(r=><Link key={r.id} className={styles.row+(r.id===id?" "+styles.selected:"")} href={href({id:r.id})}>
 <span className={styles.meta}>#{r.number} · {kinds[r.kind]} · {r.payload.locale.toUpperCase()}</span>
 <strong>{r.payload.name}</strong><span className={styles.badge}>{statuses[r.status]}</span><small>{date(r.created_at)}</small>
 </Link>)}</div>
 <nav className={styles.nav} aria-label="Страници">{offset>0&&<Link className={styles.secondary} href={href({offset:String(Math.max(0,offset-50))})}>← Назад</Link>}
 {data&&offset+50<data.total&&<Link className={styles.secondary} href={href({offset:String(offset+50)})}>Напред →</Link>}</nav>
 </section>
 <section className={styles.panel}>
 {detail?.error?<p role="alert">Запитването не е достъпно.</p>:!row?<div className={styles.detailEmpty}><small>ПАНЕЛ ЗА ОБРАБОТКА</small><h2>Детайли на запитването</h2><p>{rows.length?"Изберете запитване от списъка, за да видите контактите, бележките и историята.":"Когато постъпи запитване, тук ще виждате контактите, бележките и историята му."}</p></div>:<>
 <div className={styles.detailHead}><div><small>#{row.number} · {kinds[row.kind]} · {date(row.created_at)}</small><h2>{row.payload.name}</h2></div><span className={styles.badge}>{statuses[row.status]}</span></div>
 <details className={styles.accordion}>
 <summary>Контакти и данни</summary><div className={styles.accordionBody}>
 <div className={styles.info}><span>Език <strong>{row.payload.locale.toUpperCase()}</strong></span><span>Телефон <strong>{row.payload.phone||"—"}</strong></span>
 <span>Имейл <strong>{row.payload.email||"—"}</strong></span><span>Оферта <strong>{row.listing_code||"—"}</strong></span></div>
 {row.kind==="transport"&&<div className={styles.info}>{([["От",payload?.pickup],["До",payload?.delivery],["Товар",payload?.load],["Тегло",payload?.weight],["Размери",payload?.dimensions],["Дата",payload?.date]] as const).map(([k,v])=>v?<span key={k}>{k} <strong>{v}</strong></span>:null)}</div>}
 </div></details>
 <details className={styles.accordion} open><summary>Съобщение от клиента</summary>
 <div className={styles.accordionBody}><p className={styles.message}>{row.payload.notes||"Няма допълнителен текст."}</p></div></details>
 {replyData?.error?<p role="alert">Кореспонденцията не е достъпна. Проверете миграцията и правата.</p>:<>
 {email&&canReply?<details className={styles.accordion} open><summary>{draft?"Продължи черновата":"Нов отговор"}</summary>
 <div className={styles.accordionBody}><ReplyForm canSend={canSend} key={draft?draft.id+":"+draft.version:token}
 enquiry={row.id} token={token} address={email} subject={draft?.subject??subject} body={draft?.body??body}
 draft={draft?{id:draft.id,version:draft.version}:undefined}/></div></details>:<p className={styles.hint}>Няма валиден имейл или нямате право за отговор.</p>}
 <details className={styles.accordion}><summary>Кореспонденция · {history.length}</summary>
 <div className={styles.accordionBody}>{!history.length?<p className={styles.hint}>Все още няма изпратени или чакащи отговори.</p>:
 history.map(r=><details className={styles.accordion} key={r.id}><summary>{r.subject} · {replyStatus[r.delivery_status]??r.delivery_status}</summary>
 <div className={styles.accordionBody}><p className={styles.hint}>До {r.recipient} · {date(r.updated_at)}{r.author_email?" · "+r.author_email:""}</p>
 <p className={styles.message}>{r.body}</p>{r.error_code&&<p className={styles.hint}>Код на грешката · {r.error_code}</p>}</div></details>)}</div></details>
 </>}
 {canProcess&&<details className={styles.accordion}><summary>Статус и вътрешна бележка</summary><div className={styles.accordionBody}>
 <form action={saveInquiry} className={styles.edit}>
 <input type="hidden" name="id" value={row.id}/><input type="hidden" name="version" value={row.version}/>
 <label>Статус<select name="status" defaultValue={row.status}>{Object.entries(statuses).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
 <label>Вътрешна бележка<textarea name="note" maxLength={4000} rows={4} placeholder="Добавете бележка за екипа"/></label>
 <button className={styles.primary}>Запази обработката</button></form></div></details>}
 <details className={styles.accordion}><summary>История на обработката · {row.events?.length??0}</summary>
 <div className={styles.accordionBody}>{!row.events?.length?<p className={styles.hint}>Все още няма записани действия.</p>:row.events.map(e=><article key={e.id} className={styles.event}><strong>{statuses[e.status]}</strong> · {date(e.created_at)}{e.note&&<p className={styles.message}>{e.note}</p>}</article>)}</div></details>
 </>}
 </section></div>}
 </div></AdminFrame>
}
