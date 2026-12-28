import {requireQuoteAccess} from "@/app/admin/staff/quote-access-check";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {QUOTE_PATH,QUOTE_UUID,parseQuote} from "@/lib/admin/client-quote";
import {getQuoteLabels} from "@/lib/admin/quote-labels";
import {rentalText} from "@/lib/admin/rental-labels";
import {rentalWords} from "@/lib/admin/rental-document-labels";
import {quoteUi} from "@/lib/admin/quote-ui";
import {AdminFrame,Feedback,adminStyles as styles} from "@/app/admin/admin-ui";
import {clientQuoteAction,syncQuoteCalendar} from "../actions";
import {quoteWorkspaceAction} from "../workspace-actions";
import {RentalFields} from "../rental-fields";
import {CommercialFields} from "../commercial-fields";
import {QuotePhoto} from "../quote-photo";
import ui from "../quote-workspace.module.css";
import {QuoteSection} from "../quote-section";
import {QuoteLiveSummary} from "../quote-live-summary";
import compact from "../quote-compact.module.css";

const words={
 bg:{quote:"Клиентски оферти",draft:"Чернова",final:"Завършена",revise:"Създай редакция",remove:"Изтрий черновата",confirm:"Потвърждавам изтриването на черновата",edit:"Редакция на черновата",history:"История на редакциите",previous:"Предходна оферта",next:"Следваща редакция",pricing:"Цени и условия",parties:"Страни",machine:"Машина",actions:"Действия",calendar:"Синхронизирай с календара",calendarNote:"Календарът остава свързан с предходната оферта. Проверете периода в календара преди промяна.",confirmFinalize:"Завършването заключва записаните условия.",conflict:"Офертата е променена. Обновете страницата.",error:"Действието не е изпълнено. Проверете данните и наличните миграции.",saved:"Действието е изпълнено.",revision:"Редакцията е готова за преглед и промяна.",tax:"Режим на ДДС",unknown:"Не е посочено",standard:"България · 20%",reverse:"Обратно начисляване",exempt:"Освободена доставка",zero:"Нулева ставка",custom:"Друга ставка",by:"Изготвил",noDelete:"Изтриването е окончателно."},
 en:{quote:"Customer quotations",draft:"Draft",final:"Final",revise:"Create revision",remove:"Delete draft",confirm:"I confirm deletion of this draft",edit:"Edit draft",history:"Revision history",previous:"Previous quotation",next:"Next revision",pricing:"Pricing and terms",parties:"Parties",machine:"Machine",actions:"Actions",calendar:"Sync with calendar",calendarNote:"The calendar remains linked to the previous quotation. Check the calendar before changing the period.",confirmFinalize:"Finalizing locks the saved terms.",conflict:"The quotation changed. Refresh the page.",error:"Action failed. Check the fields and migrations.",saved:"Action completed.",revision:"Revision ready to review and edit.",tax:"VAT treatment",unknown:"Not specified",standard:"Bulgaria · 20%",reverse:"Reverse charge",exempt:"Exempt supply",zero:"Zero rate",custom:"Other rate",by:"Prepared by",noDelete:"Deletion is permanent."},
 el:{quote:"Προσφορές πελατών",draft:"Πρόχειρο",final:"Οριστική",revise:"Νέα αναθεώρηση",remove:"Διαγραφή πρόχειρου",confirm:"Επιβεβαιώνω τη διαγραφή",edit:"Επεξεργασία πρόχειρου",history:"Ιστορικό",previous:"Προηγούμενη προσφορά",next:"Επόμενη αναθεώρηση",pricing:"Τιμές και όροι",parties:"Μέρη",machine:"Μηχάνημα",actions:"Ενέργειες",calendar:"Συγχρονισμός ημερολογίου",calendarNote:"Το ημερολόγιο παραμένει συνδεδεμένο με την προηγούμενη προσφορά.",confirmFinalize:"Η οριστικοποίηση κλειδώνει τους όρους.",conflict:"Η προσφορά άλλαξε. Ανανεώστε τη σελίδα.",error:"Η ενέργεια απέτυχε. Ελέγξτε τα στοιχεία και τις μεταβάσεις.",saved:"Η ενέργεια ολοκληρώθηκε.",revision:"Η αναθεώρηση είναι έτοιμη.",tax:"Καθεστώς ΦΠΑ",unknown:"Δεν ορίστηκε",standard:"Βουλγαρία · 20%",reverse:"Αντίστροφη χρέωση",exempt:"Απαλλαγή",zero:"Μηδενικός συντελεστής",custom:"Άλλος συντελεστής",by:"Συντάκτης",noDelete:"Η διαγραφή είναι οριστική."},
 sr:{quote:"Ponude klijentima",draft:"Nacrt",final:"Završena",revise:"Napravi reviziju",remove:"Obriši nacrt",confirm:"Potvrđujem brisanje nacrta",edit:"Uredi nacrt",history:"Istorija revizija",previous:"Prethodna ponuda",next:"Sledeća revizija",pricing:"Cene i uslovi",parties:"Strane",machine:"Mašina",actions:"Radnje",calendar:"Sinhronizuj kalendar",calendarNote:"Kalendar ostaje povezan sa prethodnom ponudom.",confirmFinalize:"Završavanje zaključava uslove.",conflict:"Ponuda je promenjena. Osvežite stranicu.",error:"Radnja nije uspela. Proverite podatke i migracije.",saved:"Radnja je završena.",revision:"Revizija je spremna za izmenu.",tax:"PDV režim",unknown:"Nije navedeno",standard:"Bugarska · 20%",reverse:"Obrnuto zaduženje",exempt:"Oslobođeno",zero:"Nulta stopa",custom:"Druga stopa",by:"Sastavio",noDelete:"Brisanje je trajno."}
};
const languageFor={bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"} as const;
type History={parent_id?:string;parent_number?:number;child_id?:string;child_number?:number;child_state?:string};

export default async function QuoteDetail({params,searchParams}:{params:Promise<{quoteId:string}>;searchParams:Promise<{error?:string;saved?:string;calendar_error?:string;calendar_saved?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 const access=await requireQuoteAccess(staff);
 const {quoteId}=await params;if(!QUOTE_UUID.test(quoteId))notFound();
 const [query,locale,result,history,connection,requestContext]=await Promise.all([
  searchParams,getAdminLocale(),
  staff.client.rpc("admin_client_quote_rental",{p_action:"read",p_id:quoteId,p_version:null,p_data:null}),
  staff.client.rpc("admin_quote_workspace",{p_action:"read",p_id:quoteId,p_version:null}),
  staff.client.rpc("admin_rental_connections",{p_customer_id:null,p_quote_id:quoteId}),
  staff.client.rpc("admin_rental_requests",{p_action:"quote_context",p_id:quoteId,p_data:{}})
 ]);
 const q=parseQuote(result.data);const w=words[locale];const t=(s:string)=>quoteUi(locale,s);
 if(result.error||!q)return <AdminFrame signedIn staff={staff}><Feedback>{t("Офертата временно не е достъпна.")}</Feedback><Link href={QUOTE_PATH}>{t("Назад")}</Link></AdminFrame>;
 const requestInfo=requestContext.data as {number:number;payload:{start:string;end:string;transport:boolean;operator:boolean;city:string;address:string;notes:string}}|null;
 const h=(history.data??{}) as History;
 const customerId=connection.data?.customer_id;
 const l=getQuoteLabels(languageFor[locale]);const r=rentalText(languageFor[locale]);
 const rl=r;
 const rental=q.snapshot.machine.kind==="rental";
 const machine=q.snapshot.machine as typeof q.snapshot.machine & {photo_listing_id?:string;photo_asset_id?:string};
 const photo=machine.photo_listing_id&&machine.photo_asset_id&&QUOTE_UUID.test(machine.photo_listing_id)&&QUOTE_UUID.test(machine.photo_asset_id)
  ?"/api/public-catalog-media/"+machine.photo_listing_id+"/"+machine.photo_asset_id:undefined;
 const hidden=(action:string)=><><input type="hidden" name="action" value={action}/><input type="hidden" name="id" value={q.id}/><input type="hidden" name="version" value={q.version}/></>;
 const fact=(label:string,value:string|null|undefined)=><div className={ui.fact} key={label}><dt>{label}</dt><dd>{value||"—"}</dd></div>;
 const money=(v:string|null|undefined)=>v==null||v===""?"—":Number.isFinite(Number(v))?new Intl.NumberFormat(languageFor[locale],{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(v))+" "+q.terms.currency:v;
 const date=(v:string|undefined)=>{if(!v)return "—";const m=/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(v);return m?m[3]+"."+m[2]+"."+m[1]+(m[4]?" "+m[4]:""):v;};
 const term=q.terms as typeof q.terms & {tax_mode?:string;tax_rate?:string};
 const period=term.period&&term.period in r?r[term.period as keyof typeof r]:term.unit||"";
 const operator=term.operator&&term.operator in r?r[term.operator as keyof typeof r]:term.operator;
 const tax=term.tax_mode==="bg_standard"?w.standard:term.tax_mode==="reverse_charge"?w.reverse:term.tax_mode==="exempt"?w.exempt:term.tax_mode==="zero"?w.zero:term.tax_mode==="custom"?w.custom+" "+(term.tax_rate||"")+"%":w.unknown;
 return <AdminFrame signedIn staff={staff}><main className={ui.page}>
  <nav className={ui.crumb}><Link href="/admin">{({bg:"Администрация",en:"Administration",el:"Διαχείριση",sr:"Administracija"} as const)[locale]}</Link><span>/</span><Link href={QUOTE_PATH}>{w.quote}</Link><span>/</span><span>OFF-{q.number}</span></nav>
  <header className={ui.hero}>
   <QuotePhoto src={photo} alt={machine.title||w.machine}/>
   <div className={ui.identity}><span className={ui.quoteKind}>{({
     bg:rental?"Оферта за наем":"Оферта за продажба",
     en:rental?"Rental quotation":"Sales quotation",
     el:rental?"Προσφορά μίσθωσης":"Προσφορά πώλησης",
     sr:rental?"Ponuda za zakup":"Ponuda za prodaju"
    } as const)[locale]}</span><h1>OFF-{q.number}</h1>
    <p>{machine.title} · {machine.code}</p><p>{q.snapshot.customer.name}</p>
    <span className={ui.badge+" "+(q.state==="final"?ui.final:"")}>{q.state==="final"?w.final:w.draft}</span>
   </div>
   <div className={ui.actions}>
    <Link className={ui.secondary} href={QUOTE_PATH+"/"+q.id+"/print"} target="_blank">{t("Преглед / PDF")}</Link>
    {q.state==="final"&&!history.error&&(h.child_id
      ?<Link className={ui.primary} href={QUOTE_PATH+"/"+h.child_id}>{w.next}</Link>
      :access.manage?<form action={quoteWorkspaceAction}>{hidden("revise")}<button className={ui.primary}>{w.revise}</button></form>:null)}
    {access.manage&&q.state==="draft"&&<a className={ui.primary} href="#edit-quote">{w.edit}</a>}
   </div>
  </header>
  {requestInfo&&<section className={ui.card}><h2>{({bg:"Запитване от клиента",en:"Customer enquiry",el:"Αίτημα πελάτη",sr:"Upit klijenta"} as const)[locale]} · RRQ-{String(requestInfo.number).padStart(6,"0")}</h2>
   <p>{date(requestInfo.payload.start)} – {date(requestInfo.payload.end)} · {[requestInfo.payload.city,requestInfo.payload.address].filter(Boolean).join(", ")}</p>
   <p>{requestInfo.payload.transport&&({bg:"Транспорт",en:"Transport",el:"Μεταφορά",sr:"Prevoz"} as const)[locale]} {requestInfo.payload.operator&&({bg:"Оператор",en:"Operator",el:"Χειριστής",sr:"Operater"} as const)[locale]}</p>
   {requestInfo.payload.notes&&<p>{requestInfo.payload.notes}</p>}
   <p>{({bg:"Проверете календара и въведете потвърдените условия в офертата.",en:"Check the calendar and enter the confirmed terms in the quotation.",el:"Ελέγξτε το ημερολόγιο και καταχωρίστε τους επιβεβαιωμένους όρους.",sr:"Proverite kalendar i unesite potvrđene uslove."} as const)[locale]}</p>
   <Link href="/admin/workspace/availability">{({bg:"Наличност и календар",en:"Availability and calendar",el:"Διαθεσιμότητα",sr:"Dostupnost i kalendar"} as const)[locale]}</Link>
  </section>}
  {(query.error||history.error)&&<Feedback>{query.error==="conflict"?w.conflict:w.error}</Feedback>}
  {query.calendar_error&&<Feedback>{({bg:"Офертата е завършена, но синхронизацията с календара не е потвърдена.",en:"Quotation finalized. Calendar sync was not confirmed.",el:"Η προσφορά ολοκληρώθηκε. Ο συγχρονισμός δεν επιβεβαιώθηκε.",sr:"Ponuda je završena. Sinhronizacija nije potvrđena."} as const)[locale]}</Feedback>}
  {query.saved&&<Feedback ok>{query.saved==="revision"?w.revision:w.saved}</Feedback>}
  {h.parent_id&&<p className={ui.note}>{w.calendarNote}</p>}
  {query.calendar_saved&&<Feedback ok>{w.saved}</Feedback>}
  <QuoteSection title={({bg:"Преглед на записаната оферта",en:"Saved quotation overview",el:"Προεπισκόπηση αποθηκευμένης προσφοράς",sr:"Pregled sačuvane ponude"} as const)[locale]} initialOpen={q.state==="final"}>
  <div className={ui.grid}><div className={ui.stack}>
   <section className={ui.card}><h2>{w.pricing}</h2><dl className={ui.facts}>
    {fact(l.quantity,term.quantity)}{fact(l.rate,money(term.rate)+(period?" / "+period:""))}
    {fact(l.transport,money(term.transport))}{fact(w.tax,tax)}
    {fact(l.net,money(term.net))}{fact(l.vat,money(term.vat))}{fact(l.valid,date(term.valid_until))}
   </dl><div className={ui.total}>{l.total} · {money(term.total)}</div>
   {term.notes&&<dl className={ui.facts}>{fact(l.notes,term.notes)}</dl>}</section>
   {rental&&<section className={ui.card}><h2>{r.period}</h2><dl className={ui.facts}>
    {fact(r.period,period)}{fact(r.start,date(term.start))}{fact(r.end,date(term.end))}
    {fact(r.hours,term.included_hours)}{fact(r.operator,operator)}{fact(r.deposit,term.deposit?money(term.deposit):undefined)}
   </dl></section>}
   <section className={ui.card}><h2>{w.parties}</h2><dl className={ui.facts}>
    {fact(rental?r.lessor:l.from,q.snapshot.company.name)}
    {fact(rental?r.lessee:l.to,q.snapshot.customer.legal_name||q.snapshot.customer.name)}
    {fact(r.representative,term.lessor_signer)}{fact(r.lessee+" · "+r.representative,term.lessee_signer)}
    {fact(w.by,term.prepared_name)}{fact(l.registration,q.snapshot.customer.registration)}
   </dl></section>
  </div><aside className={ui.stack}>
   <section className={ui.card}><h2>{w.machine}</h2><dl className={ui.facts}>
    {fact(w.machine,machine.title)}{fact("ID",machine.code)}{fact(({bg:"Модел",en:"Model",el:"Μοντέλο",sr:"Model"} as const)[locale],machine.model)}
    {fact(({bg:"Производител",en:"Manufacturer",el:"Κατασκευαστής",sr:"Proizvođač"} as const)[locale],machine.manufacturer)}
    {fact("№",machine.catalog_number)}
   </dl></section>
   <section className={ui.card}><h2>{w.actions}</h2><div className={ui.stack}>
    {typeof customerId==="string"&&QUOTE_UUID.test(customerId)&&<Link className={ui.secondary} href={"/admin/workspace/customers/"+customerId}>{({bg:"Отвори клиента",en:"Open customer",el:"Άνοιγμα πελάτη",sr:"Otvori klijenta"} as const)[locale]}</Link>}
    {q.state==="final"&&rental&&<Link className={ui.secondary} href={QUOTE_PATH+"/"+q.id+"/documents"}>{rentalWords(locale).title}</Link>}

    {access.finalize&&q.state==="final"&&!h.parent_id&&staff.roles.some(role=>role==="owner"||role==="admin")&&<form action={syncQuoteCalendar}>
     <input type="hidden" name="id" value={q.id}/><button className={ui.secondary}>{w.calendar}</button></form>}
    <Link className={ui.link} href="/admin/workspace/availability">{({bg:"Наличност и календар",en:"Availability and calendar",el:"Διαθεσιμότητα και ημερολόγιο",sr:"Dostupnost i kalendar"} as const)[locale]}</Link>
   </div></section>
   {(h.parent_id||h.child_id)&&<section className={ui.card}><h2>{w.history}</h2><div className={ui.stack}>
    {h.parent_id&&<Link className={ui.link} href={QUOTE_PATH+"/"+h.parent_id}>{w.previous}</Link>}
    {h.child_id&&<Link className={ui.link} href={QUOTE_PATH+"/"+h.child_id}>{w.next}</Link>}
   </div></section>}
   {access.remove&&q.state==="draft"&&!history.error&&<section className={ui.card}><h2>{w.remove}</h2>
    <form action={quoteWorkspaceAction} className={ui.maintenance}>{hidden("delete")}
     <p className={ui.note}>{w.noDelete}</p><label><input type="checkbox" name="confirm" value="yes" required/>{w.confirm}</label>
     <button className={ui.danger}>{w.remove}</button>
    </form></section>}
  </aside></div></QuoteSection>
  {q.state==="draft"&&<>
   {access.manage&&<section id="edit-quote" className={ui.card}><h2>{w.edit}</h2><form action={clientQuoteAction} className={ui.editor}>
    {hidden("save")}
    <div className={compact.layout}><div className={compact.fields}>
    <QuoteSection title={w.parties}>
    <fieldset className={styles.section}><legend>{rl.lessor} / {rl.lessee}</legend>
     <p><strong>{q.snapshot.machine.kind==="rental"?rl.lessor:t("Оферент")}</strong> · {q.snapshot.company.name||"—"}</p>
     <p><strong>{q.snapshot.machine.kind==="rental"?rl.lessee:t("Клиент")}</strong> · {q.snapshot.customer.legal_name||q.snapshot.customer.name}</p>
     <label className={styles.field}>{rl.prepared} *
      <input name="prepared_name" maxLength={160} required defaultValue={q.terms.prepared_name||q.snapshot.prepared_name||""}/></label>
     <details>
      <summary>{rl.representative}</summary>
      <label className={styles.field}>{rl.lessor} · {rl.representative}<input name="lessor_signer" maxLength={160} defaultValue={q.terms.lessor_signer||q.snapshot.lessor_representative||""}/></label>
      <label className={styles.field}>{rl.lessee} · {rl.representative}<input name="lessee_signer" maxLength={160} defaultValue={q.terms.lessee_signer||q.snapshot.lessee_representative||""}/></label>
     </details>
    </fieldset></QuoteSection>
    {rental&&<QuoteSection title={r.period} initialOpen><RentalFields terms={q.terms} locale={locale}/></QuoteSection>}
    <QuoteSection title={w.pricing} initialOpen><CommercialFields terms={q.terms} country={q.snapshot.customer.country} rental={rental} locale={locale}/></QuoteSection>
    </div><QuoteLiveSummary locale={locale} rental={rental}/></div>
    <div className={ui.saveDock+" "+compact.toolbar}><button className={ui.primary}>{t("Запази чернова")}</button>
     <Link className={ui.secondary} href={QUOTE_PATH+"/"+q.id+"/print"} target="_blank">{t("Преглед / PDF")}</Link>
     <span className={ui.note}>{({bg:"PDF показва последно запазените данни.",en:"PDF shows the last saved data.",el:"Το PDF δείχνει τα τελευταία αποθηκευμένα στοιχεία.",sr:"PDF prikazuje poslednje sačuvane podatke."} as const)[locale]}</span>
    </div>
   </form></section>}
   {access.finalize&&q.terms.net&&<form action={clientQuoteAction} className={ui.card}>{hidden("finalize")}
    <h2>{({bg:"Завършване на офертата",en:"Finalize quotation",el:"Οριστικοποίηση προσφοράς",sr:"Završi ponudu"} as const)[locale]}</h2>
    <p className={ui.note}>{w.confirmFinalize} {({bg:"Използват се последно запазените условия. Запазете редакциите предварително.",en:"The last saved terms will be used. Save any edits first.",el:"Χρησιμοποιούνται οι τελευταίοι αποθηκευμένοι όροι. Αποθηκεύστε πρώτα τις αλλαγές.",sr:"Koriste se poslednji sačuvani uslovi. Prvo sačuvajte izmene."} as const)[locale]}</p>
    <label className={ui.confirmFinalize}><input type="checkbox" name="confirm_finalize" value="yes" required/>
     {({bg:"Потвърждавам финализирането на запазената оферта",en:"I confirm finalizing the saved quotation",el:"Επιβεβαιώνω την οριστικοποίηση της αποθηκευμένης προσφοράς",sr:"Potvrđujem završavanje sačuvane ponude"} as const)[locale]}
    </label>
    <button className={ui.secondary}>{t("Завърши офертата")}</button>
   </form>}
  </>}

 </main></AdminFrame>;
}
