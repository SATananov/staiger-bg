"use client";
import Link from "next/link";
import {useEffect,useMemo,useRef,useState} from "react";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import {visibleAdminNavigation,type AdminNavItem} from "@/lib/admin/phase07-navigation";
import {hasPermission,type StaffRole} from "@/lib/admin/permissions";
import {NavIcon,navIconFor} from "./icons";
import ui from "./navigation.module.css";

const copy={
 bg:{search:"Търси в администрацията",quick:"Бърз достъп",favorites:"Любими",all:"Всички секции",results:"Резултати",empty:"Няма намерени секции.",add:"Добави в любими",remove:"Премахни от любими",collapse:"Свий менюто",expand:"Разгъни менюто",close:"Затвори менюто",rental:"Заявки за наем",service:"Сервизни заявки",operations:"Оперативни запитвания",hint:"Намерете раздел или запазете любимите си."},
 en:{search:"Search administration",quick:"Quick access",favorites:"Favourites",all:"All sections",results:"Results",empty:"No matching sections.",add:"Add to favourites",remove:"Remove from favourites",collapse:"Collapse menu",expand:"Expand menu",close:"Close menu",rental:"Rental requests",service:"Service requests",operations:"Incoming requests",hint:"Find a section or save your favourites."},
 el:{search:"Αναζήτηση διαχείρισης",quick:"Γρήγορη πρόσβαση",favorites:"Αγαπημένα",all:"Όλες οι ενότητες",results:"Αποτελέσματα",empty:"Δεν βρέθηκαν ενότητες.",add:"Προσθήκη στα αγαπημένα",remove:"Αφαίρεση από αγαπημένα",collapse:"Σύμπτυξη μενού",expand:"Ανάπτυξη μενού",close:"Κλείσιμο μενού",rental:"Αιτήματα ενοικίασης",service:"Αιτήματα σέρβις",operations:"Εισερχόμενα αιτήματα",hint:"Βρείτε ενότητα ή αποθηκεύστε αγαπημένα."},
 sr:{search:"Pretraži administraciju",quick:"Brzi pristup",favorites:"Omiljeno",all:"Sve sekcije",results:"Rezultati",empty:"Nema odgovarajućih sekcija.",add:"Dodaj u omiljeno",remove:"Ukloni iz omiljenog",collapse:"Skupi meni",expand:"Proširi meni",close:"Zatvori meni",rental:"Zahtevi za najam",service:"Servisni zahtevi",operations:"Dolazni zahtevi",hint:"Pronađite sekciju ili sačuvajte omiljene."}
};
const descriptions:Record<string,readonly [string,string,string,string]>={
 "/admin":["Общ преглед на работата","Overview of daily work","Επισκόπηση εργασίας","Pregled dnevnog rada"],
 "/admin/workspace/availability":["Заетост, резервации и график","Availability, bookings and schedule","Διαθεσιμότητα και πρόγραμμα","Dostupnost, rezervacije i raspored"],
 "/admin/workspace/rental-requests":["Нови и обработени заявки за наем","New and processed rental requests","Αιτήματα ενοικίασης","Novi i obrađeni zahtevi za najam"],
 "/admin/workspace/services/requests":["Клиентски заявки за сервиз","Customer service requests","Αιτήματα σέρβις πελατών","Servisni zahtevi klijenata"],
 "/admin/workspace/client-quotes":["Оферти, договори и документи","Quotes, contracts and documents","Προσφορές και συμβάσεις","Ponude, ugovori i dokumenti"],
 "/admin/workspace/machine-drafts":["Машинни досиета и непубликувани обяви","Machine and listing drafts","Πρόχειρα εξοπλισμού και αγγελιών","Nacrti mašina i oglasa"],
 "/admin/workspace/machines":["Досиета и данни за техниката","Equipment records and details","Φάκελοι εξοπλισμού","Dosijei i podaci opreme"],
 "/admin/workspace/email-center":["Известия и статуси на изпращане","Notifications and delivery status","Ειδοποιήσεις και παράδοση","Obaveštenja i status slanja"],
 "/admin/workspace/rentals":["Обяви и оферти за наем","Rental listings and offers","Αγγελίες ενοικίασης","Oglasi i ponude za najam"],
 "/admin/workspace/sales":["Обяви и оферти за продажба","Sales listings and offers","Αγγελίες πώλησης","Oglasi i ponude za prodaju"],
 "/admin/workspace/customers":["Клиентски досиета и контакти","Customer records and contacts","Πελάτες και επαφές","Dosijei i kontakti klijenata"],
 "/admin/workspace/services":["Сервизни поръчки и график","Service orders and schedule","Εργασίες και πρόγραμμα σέρβις","Servisni nalozi i raspored"],
 "/admin/workspace/settings":["Предпочитания за администрацията","Administration preferences","Προτιμήσεις διαχείρισης","Podešavanja administracije"]
};
const moreDescriptions:Record<string,readonly [string,string,string,string]>={
 "/admin/workspace/categories":["Категории и технически параметри","Categories and specifications","Κατηγορίες και προδιαγραφές","Kategorije i specifikacije"],
 "/admin/workspace/media":["Библиотека с изображения и файлове","Images and file library","Βιβλιοθήκη εικόνων και αρχείων","Biblioteka slika i datoteka"],
 "/admin/workspace/media-studio":["Подготовка на изображения за сайта","Prepare website imagery","Προετοιμασία εικόνων","Priprema slika za sajt"],
 "/admin/workspace/documents":["Техническа документация и версии","Technical documents and versions","Τεχνικά έγγραφα και εκδόσεις","Tehnička dokumentacija i verzije"],
 "/admin/workspace/register":["Служебни записи и регистрация","Staff records and registration","Υπηρεσιακές εγγραφές","Službene evidencije i registracija"],
 "/admin/workspace/transport":["Специализиран транспорт","Specialist transport","Ειδικές μεταφορές","Specijalizovani transport"],
 "/admin/workspace/projects":["Представяне на изпълнени проекти","Completed project showcase","Ολοκληρωμένα έργα","Realizovani projekti"],
 "/admin/workspace/pages":["Съдържание на публичните страници","Public page content","Περιεχόμενο σελίδων","Sadržaj javnih stranica"],
 "/admin/workspace/translations":["Езикови версии на съдържанието","Content language versions","Γλωσσικές εκδόσεις","Jezičke verzije sadržaja"],
 "/admin/workspace/inquiries":["Общи клиентски запитвания","General customer enquiries","Γενικά αιτήματα πελατών","Opšti upiti klijenata"],
 "/admin/staff":["Служители и достъп","Staff and access","Προσωπικό και πρόσβαση","Zaposleni i pristup"],
 "/admin/audit":["История на административните действия","Administrative activity history","Ιστορικό ενεργειών","Istorija administrativnih radnji"],
 "/admin/legacy":["Преглед на внесения каталог","Review the imported catalogue","Έλεγχος εισαγόμενου καταλόγου","Pregled uvezenog kataloga"],
 "/admin/legacy/batches":["Групи записи от импорта","Import batches","Ομάδες εισαγωγής","Grupe uvoza"],
 "/admin/legacy/records":["Оригинални записи от импорта","Original imported records","Αρχικές εγγραφές","Izvorni zapisi"],
 "/admin/legacy/duplicates":["Проверка за дублирани записи","Review possible duplicates","Έλεγχος διπλοτύπων","Provera duplikata"],
 "/admin/legacy/specifications":["Преглед на техническите данни","Review technical data","Έλεγχος τεχνικών δεδομένων","Pregled tehničkih podataka"],
 "/admin/legacy/missing":["Липсващи данни в каталога","Missing catalogue data","Ελλιπή στοιχεία καταλόγου","Podaci koji nedostaju"],
 "/admin/legacy/media":["Проверка на внесените изображения","Review imported media","Έλεγχος εικόνων","Pregled uvezenih slika"],
 "/admin/legacy/commercial":["Преглед на търговските данни","Review commercial data","Εμπορικά δεδομένα","Pregled komercijalnih podataka"],
 "/admin/legacy/publication":["Подготовка за публикация","Publication queue","Ουρά δημοσίευσης","Red za objavu"],
 "/admin/legacy/history":["История на импорта","Import history","Ιστορικό εισαγωγής","Istorija uvoza"],
 "/admin/legacy/storage":["Преглед на използваното място","Storage overview","Επισκόπηση αποθήκευσης","Pregled skladišta"]
};
const general:readonly [string,string,string,string]=["Отвори секцията","Open section","Άνοιγμα ενότητας","Otvori sekciju"];
const localeIndex={bg:0,en:1,el:2,sr:3} as const;
const quickPaths=["/admin","/admin/workspace/availability","/admin/workspace/rental-requests","/admin/workspace/services/requests","/admin/workspace/client-quotes"];
const normalize=(s:string)=>s.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();

export function AdminNavigation({roles,pathname,email,onToggle,onNavigate,onOpen,onClose}:{
 roles:readonly StaffRole[];pathname:string;email:string;
 onToggle:()=>void;onNavigate:()=>void;onOpen:()=>void;onClose:()=>void;
}){
 const {locale,t}=useAdminLocale(),c=copy[locale];
 const labelFor=(label:string)=>label==="Чернови"?({bg:"Чернови",en:"Drafts",el:"Πρόχειρα",sr:"Nacrti"} as const)[locale]:t(label);
 const input=useRef<HTMLInputElement>(null);
 const [query,setQuery]=useState(""),[favorites,setFavorites]=useState<string[]>([]);
 const storageKey="staiger-admin-favorites:"+email.toLowerCase();
 const groups=useMemo(()=>{
  const base=visibleAdminNavigation(roles);
  const items:AdminNavItem[]=[];
  if(hasPermission(roles,"customers:manage")){
   items.push({label:c.rental,href:"/admin/workspace/rental-requests",permission:"customers:manage"},
    {label:c.service,href:"/admin/workspace/services/requests",permission:"customers:manage"});
  }
  const known=new Set(base.flatMap(g=>g.items.map(i=>i.href)));
  const extra=items.filter(i=>!known.has(i.href));
  return extra.length?[{label:c.operations,items:extra},...base]:base;
 },[roles,c.rental,c.service,c.operations]);
 const items=groups.flatMap(g=>g.items);
 const byPath=new Map(items.map(i=>[i.href,i]));
 const quick=quickPaths.flatMap(p=>byPath.has(p)?[byPath.get(p)!]:[]);
 const saved=favorites.flatMap(p=>byPath.has(p)&&!quickPaths.includes(p)?[byPath.get(p)!]:[]);
 const description=(i:AdminNavItem)=>(descriptions[i.href]??moreDescriptions[i.href]??general)[localeIndex[locale]];
 const q=normalize(query);
 const results=q?items.filter(i=>normalize([labelFor(i.label),i.label,i.href,description(i)].join(" ")).includes(q)):[];
 const sections=groups.map(g=>({...g,items:g.items.filter(i=>i.href!=="/admin")})).filter(g=>g.items.length>0);
 const [accordion,setAccordion]=useState<{path:string;group:string|null}|null>(null);
 const currentGroup=sections.find(g=>g.items.some(i=>pathname===i.href||
   (i.href!=="/admin"&&pathname.startsWith(i.href+"/"))))?.label??null;
 const openGroup=accordion?.path===pathname?accordion.group:currentGroup;
 function toggleGroup(label:string){
  setAccordion({path:pathname,group:openGroup===label?null:label});
 }

 useEffect(()=>{
  const frame=requestAnimationFrame(()=>{
   try{const parsed=JSON.parse(localStorage.getItem(storageKey)??"[]");
    setFavorites(Array.isArray(parsed)?parsed.filter((v):v is string=>typeof v==="string"):[]);
   }catch{setFavorites([]);}
  });
  return ()=>cancelAnimationFrame(frame);
 },[storageKey]);
 useEffect(()=>{
  function key(e:KeyboardEvent){
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){
    e.preventDefault();onOpen();requestAnimationFrame(()=>input.current?.focus());
   }
   if(e.key==="Escape"&&document.activeElement===input.current){setQuery("");input.current?.blur();}
  }
  window.addEventListener("keydown",key);return ()=>window.removeEventListener("keydown",key);
 },[onOpen]);
 function star(path:string){
  const next=favorites.includes(path)?favorites.filter(p=>p!==path):[...favorites,path];
  setFavorites(next);
  try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{/* Optional browser preference. */}
 }
 function go(){setQuery("");onNavigate();}
 function active(path:string){
  const matches=items.filter(i=>pathname===i.href||(i.href!=="/admin"&&pathname.startsWith(i.href+"/")));
  return matches.sort((a,b)=>b.href.length-a.href.length)[0]?.href===path;
 }
 function row(i:AdminNavItem,short=false){
  const favorite=favorites.includes(i.href);
  return <div key={i.href} className={ui.row}>
   <Link prefetch={false} href={i.href} onClick={go} aria-current={active(i.href)?"page":undefined} className={ui.item} data-short={short||undefined}>
    <span className={ui.icon}><NavIcon name={navIconFor(i.href)}/></span>
    <span className={ui.itemText}><strong>{labelFor(i.label)}</strong>{!short&&<small>{description(i)}</small>}</span>
   </Link>
   {!quickPaths.includes(i.href)&&<button type="button" className={ui.star} aria-pressed={favorite} aria-label={(favorite?c.remove:c.add)+": "+labelFor(i.label)} title={favorite?c.remove:c.add} onClick={()=>star(i.href)}>
    <NavIcon name="star" filled={favorite}/>
   </button>}
  </div>;
 }
 return <nav className={ui.navigation} aria-label={t("Административна навигация")}>
  <div className={ui.full}>
   <div className={ui.toolbar}>
    <button className={ui.collapse} type="button" onClick={onToggle}><NavIcon name="collapse"/> {c.collapse}</button>
    <button className={ui.close} type="button" onClick={onClose} aria-label={c.close}><NavIcon name="close"/></button>
   </div>
   <label className={ui.search}><NavIcon name="search"/><input ref={input} value={query} onChange={e=>setQuery(e.target.value)} placeholder={c.search} aria-label={c.search}/></label>
   {q?<section className={ui.section}><h2>{c.results}</h2>{results.length?results.map(i=>row(i)):<p className={ui.empty}>{c.empty}</p>}</section>:<>
    <section className={ui.section}><h2>{c.quick}</h2><div className={ui.rows}>{quick.map(i=>row(i,true))}</div></section>
    {saved.length>0&&<section className={ui.section}><h2>{c.favorites}</h2><div className={ui.rows}>{saved.map(i=>row(i,true))}</div></section>}
    <section className={ui.section}><h2>{c.all}</h2>
     {sections.map(g=><details className={ui.group} key={g.label} open={openGroup===g.label} data-current={g.items.some(i=>active(i.href))||undefined}>
      <summary onClick={e=>{e.preventDefault();toggleGroup(g.label);}}><span className={ui.icon}><NavIcon name={navIconFor(g.items[0]?.href??"")}/></span><strong>{t(g.label)}</strong><span className={ui.chevron}><NavIcon name="chevron"/></span></summary>
      <div className={ui.rows}>{g.items.map(i=>row(i))}</div>
     </details>)}
    </section>
   </>}
  </div>
  <div className={ui.rail}>
   <button type="button" className={ui.railButton} onClick={onToggle} title={c.expand} aria-label={c.expand}><NavIcon name="collapse"/></button>
   {items.map(i=><Link key={i.href} prefetch={false} href={i.href} onClick={go} title={labelFor(i.label)} aria-label={labelFor(i.label)} aria-current={active(i.href)?"page":undefined} className={ui.railButton}><NavIcon name={navIconFor(i.href)}/></Link>)}
  </div>
 </nav>;
}

