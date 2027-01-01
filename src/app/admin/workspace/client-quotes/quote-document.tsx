import {PreviewLanguageForm} from "@/app/admin/ui/preview-language-form";
import {DocumentTextPreview,PreviewText} from "@/app/admin/ui/document-preview";
import {quotePreviewLanguages} from "@/lib/admin/quote-preview-language";
import toolbar from "./print-toolbar.module.css";
import Link from "next/link";
import {QUOTE_PATH,type ClientQuote} from "@/lib/admin/client-quote";
import {getQuoteLabels} from "@/lib/admin/quote-labels";
import {rentalText} from "@/lib/admin/rental-labels";
import {machineLabels} from "@/lib/admin/quote-machine-labels";
import {PrintButton} from "./print-button";
import {QuoteEmail} from "./quote-email";
import {DocumentPhoto} from "./document-photo";
import styles from "./quote-document.module.css";
import {operatorLabels} from "@/lib/admin/operator-labels";

export function QuoteDocument({quote:q,contract}:{quote:ClientQuote;contract:boolean}){
 const s=q.snapshot,t=q.terms,l=getQuoteLabels(s.language),r=rentalText(s.language),m=machineLabels(s.language);
 const rental=s.machine.kind==="rental";
 const locale=s.language;
 const words={
  bg:{terms:"Цени и условия",price:"Цена",per:"за",photo:"Снимка на машината"},
  en:{terms:"Pricing and terms",price:"Price",per:"per",photo:"Machine photo"},
  el:{terms:"Τιμές και όροι",price:"Τιμή",per:"ανά",photo:"Φωτογραφία μηχανήματος"},
  sr:{terms:"Cene i uslovi",price:"Cena",per:"po",photo:"Fotografija mašine"}
 };
 const w=words[locale.slice(0,2) as keyof typeof words]??words.bg;
 const machine=s.machine as typeof s.machine & {photo_listing_id?:string;photo_asset_id?:string};
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const photo=machine.photo_listing_id&&machine.photo_asset_id&&uuid.test(machine.photo_listing_id)&&uuid.test(machine.photo_asset_id)
  ? "/api/public-catalog-media/"+machine.photo_listing_id+"/"+machine.photo_asset_id:undefined;
 const date=(v:string|undefined)=>{
  if(!v)return undefined;
  const match=/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v);
  if(!match)return v;
  const d=new Date(Date.UTC(+match[1],+match[2]-1,+match[3]));
  if(!Number.isFinite(d.getTime()))return v;
  return new Intl.DateTimeFormat(locale,{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"UTC"}).format(d)+(match[4]?" "+match[4]+":"+match[5]:"");
 };
 const money=(v:string|null|undefined)=>{
  if(v==null||v==="")return "—";
  const n=Number(v);
  return Number.isFinite(n)?new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:2}).format(n)+" "+t.currency:v;
 };
 const period=t.period&&t.period in r?r[t.period as keyof typeof r]:t.unit||undefined;
 const ol=operatorLabels[(locale.slice(0,2) as keyof typeof operatorLabels)]??operatorLabels.bg;
 const operator=t.operator==="separate"?ol.separate:t.operator&&t.operator in r?r[t.operator as keyof typeof r]:undefined;
 const logo=s.company.logo&&/^[A-Za-z0-9+/]+={0,2}$/.test(s.company.logo)?"data:image/webp;base64,"+s.company.logo:"/images/brand/logo-master.svg";
 const fact=(label:string,value:string|null|undefined)=>value?<div className={styles.fact} key={label}><dt>{label}</dt><dd>{value}</dd></div>:null;
 const tax=t as typeof t & {tax_mode?:string;tax_rate?:string};
 const taxNames={
  bg:{reverse_charge:"Обратно начисляване",exempt:"Освободена доставка",zero:"Нулева ставка",item:"Брой",set:"Комплект",metre:"Метър",kilogram:"Килограм",tonne:"Тон",service:"Услуга"},
  en:{reverse_charge:"Reverse charge",exempt:"Exempt supply",zero:"Zero rate",item:"Item",set:"Set",metre:"Metre",kilogram:"Kilogram",tonne:"Tonne",service:"Service"},
  el:{reverse_charge:"Αντίστροφη χρέωση",exempt:"Απαλλαγή",zero:"Μηδενικός συντελεστής",item:"Τεμάχιο",set:"Σετ",metre:"Μέτρο",kilogram:"Κιλό",tonne:"Τόνος",service:"Υπηρεσία"},
  sr:{reverse_charge:"Obrnuto zaduženje",exempt:"Oslobođeno",zero:"Nulta stopa",item:"Komad",set:"Komplet",metre:"Metar",kilogram:"Kilogram",tonne:"Tona",service:"Usluga"}
 };
 const tn=taxNames[locale.slice(0,2) as keyof typeof taxNames]??taxNames.bg;
 const unit=t.unit&&t.unit in tn?tn[t.unit as keyof typeof tn]:t.unit;
 const treatment=tax.tax_mode&&["reverse_charge","exempt","zero"].includes(tax.tax_mode)?tn[tax.tax_mode as "reverse_charge"|"exempt"|"zero"]:undefined;
 const vatLabel=treatment?l.vat+" · "+treatment:tax.tax_rate?l.vat+" ("+tax.tax_rate+"%)":l.vat;
 const rows: [string,string|undefined][]=[
  [l.quantity,t.quantity||undefined],
  [rental?w.price+(period?" "+w.per+" "+period:""):l.rate,t.rate?money(t.rate):undefined],
  ...(!rental&&unit?[[l.unit,unit] as [string,string]]:[]),
  ...(t.transport&&Number(t.transport)!==0?[[l.transport,money(t.transport)] as [string,string]]:[]),
  ...(rental&&t.operator==="separate"&&t.operator_total?[[ol.price+" · "+t.operator_quantity+" × "+money(t.operator_rate),money(t.operator_total)] as [string,string]]:[]),
  [l.net,t.net?money(t.net):undefined],[vatLabel,t.vat?money(t.vat):undefined],
  [l.total,t.total?money(t.total):undefined]
 ];
 const periodFacts=[fact(r.period,period),fact(r.start,date(t.start)),fact(r.end,date(t.end)),
  fact(r.hours,t.included_hours),fact(r.operator,operator),fact(r.deposit,t.deposit?money(t.deposit):undefined)];
 return <main className={styles.page}>
  <div className={toolbar.toolbar}><Link className={toolbar.button} aria-label={({bg:"Към офертата",en:"Back to quotation",el:"Πίσω στην προσφορά",sr:"Nazad na ponudu"} as const)[locale.slice(0,2) as "bg"|"en"|"el"|"sr"]??"Към офертата"} href={QUOTE_PATH+"/"+q.id}>{({bg:"← Към офертата",en:"← Back to quotation",el:"← Πίσω στην προσφορά",sr:"← Nazad na ponudu"} as const)[locale.slice(0,2) as "bg"|"en"|"el"|"sr"]??"← Към офертата"}</Link><PrintButton label={l.print}/><QuoteEmail key={s.language} email={s.customer.email} number={q.number} language={s.language} contract={contract} draft={q.state==="draft"}/></div>
  <PreviewLanguageForm className={toolbar.toolbar} action={QUOTE_PATH+"/"+q.id+"/"+(contract?"contract":"print")}>
   <label>{({bg:"Език на PDF",en:"PDF language",el:"Γλώσσα PDF",sr:"Jezik PDF-a"} as const)[locale.slice(0,2) as "bg"|"en"|"el"|"sr"]??"Език на PDF"}{" "}
    <select name="lang" defaultValue={locale} className={toolbar.button}>
     {quotePreviewLanguages.map(language=><option key={language} value={language}>{{"bg-BG":"Български","en-GB":"English","el-GR":"Ελληνικά","sr-Latn-RS":"Srpski"}[language]}</option>)}
    </select>
   </label>
   <button className={toolbar.button} type="submit">{({bg:"Преглед на езика",en:"Preview language",el:"Προεπισκόπηση γλώσσας",sr:"Pregled jezika"} as const)[locale.slice(0,2) as "bg"|"en"|"el"|"sr"]??"Преглед на езика"}</button>
   <span>{({bg:"Свободният текст остава в оригинал.",en:"Free text remains in the original language.",el:"Το ελεύθερο κείμενο παραμένει στο πρωτότυπο.",sr:"Slobodan tekst ostaje u originalu."} as const)[locale.slice(0,2) as "bg"|"en"|"el"|"sr"]??"Свободният текст остава в оригинал."}</span>
  </PreviewLanguageForm>
  <DocumentTextPreview previewId={"quote:"+q.id} key={s.language} language={s.language as import("@/lib/admin/quote-preview-language").QuotePreviewLanguage} texts={[t.notes]}>
  <article className={styles.sheet}>
   <header className={styles.header}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img className={styles.logo} src={logo} alt="STAIGER BG"/>
    <div><h1>{contract?r.contract:l.title}</h1>
     <p className={styles.reference}>{l.number} OFF-{q.number}{!contract&&q.state==="draft"&&" · "+l.draft}</p>
    </div>
   </header>
   <div className={styles.meta}><span>{l.date} · {date(q.created_at.slice(0,10))}</span><span>{l.valid} · {date(t.valid_until)||"—"}</span></div>
   {contract&&<p className={styles.notice}>{r.review}</p>}
   <div className={styles.parties}>
    <section className={styles.card}><h2>{rental?r.lessor:l.from}</h2><strong>{s.company.name}</strong>
     {s.company.address&&<p>{s.company.address}</p>}{s.company.eik&&<p>{l.registration} {s.company.eik}</p>}
     {s.company.vat&&<p>{s.company.vat}</p>}{t.lessor_signer&&<p>{r.representative} · {t.lessor_signer}</p>}
     {s.company.email&&<p>{s.company.email}</p>}{s.company.phone&&<p>{s.company.phone}</p>}
    </section>
    <section className={styles.card}><h2>{rental?r.lessee:l.to}</h2><strong>{s.customer.legal_name||s.customer.name}</strong>
     {[s.customer.address,s.customer.postal_code,s.customer.city,s.customer.country].some(Boolean)&&<p>{[s.customer.address,s.customer.postal_code,s.customer.city,s.customer.country].filter(Boolean).join(", ")}</p>}
     {s.customer.registration&&<p>{l.registration} {s.customer.registration}</p>}{s.customer.vat&&<p>{s.customer.vat}</p>}
     {t.lessee_signer&&t.lessee_signer.trim().toLocaleLowerCase()!==(s.customer.legal_name||s.customer.name).trim().toLocaleLowerCase()&&<p>{r.representative} · {t.lessee_signer}</p>}{s.customer.email&&<p>{s.customer.email}</p>}
    </section>
   </div>
   <section className={styles.section}><h2>{m.machine}</h2>
    <div className={styles.machine}>
     <DocumentPhoto src={photo} alt={w.photo}/>
     <dl className={styles.facts}>
      {fact(m.title,s.machine.title)}{fact(m.model,s.machine.model)}{fact(m.maker,s.machine.manufacturer)}
      {fact(m.inventory,s.machine.catalog_number)}
      {s.machine.code!==s.machine.catalog_number&&fact(m.code,s.machine.code)}
     </dl>
    </div>
   </section>
   {rental&&periodFacts.some(Boolean)&&<section className={styles.section}><h2>{r.period}</h2>
    <dl className={styles.facts}>{periodFacts}</dl>
   </section>}
   <section className={styles.section}><h2>{w.terms}</h2>
    <table className={styles.prices}><tbody>{rows.filter(([,value])=>value!==undefined).map(([label,value])=><tr key={label} className={label===l.total?styles.total:undefined}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody></table>
   </section>
   {t.notes&&<section className={styles.section}><h2>{l.notes}</h2><p className={styles.notes}><PreviewText value={t.notes}/></p></section>}
   <footer className={styles.footer}><p>{r.prepared} · {t.prepared_name||s.prepared_name||"—"}</p>
    {contract&&<div className={styles.signatures}>
     <p>{r.lessor} · {t.lessor_signer||s.company.name}<br/>{r.signature} __________________</p>
     <p>{r.lessee} · {t.lessee_signer||s.customer.legal_name||s.customer.name}<br/>{r.signature} __________________</p>
    </div>}
   </footer>
  </article>
  </DocumentTextPreview>
 </main>;
}
