import type {Locale} from "@/config/locales";
import styles from "./rental-document-library.module.css";
const files=["01_Offer","02_Acceptance","03_Contract","04_Extension","05_Handover","06_Return","07_Transport","08_Incident","09_Damage","10_Downtime","11_Replacement","12_Accessories","13_Settlement","14_Commercial_Addendum","15_Technical_Documents"];
const copy={
 bg:{title:"Примерни документи",note:"Примерни бланки на избрания език. Конкретните условия се уточняват по офертата и договора. Преди подписване е необходим юридически преглед.",view:"Виж PDF",download:"Изтегли",all:"Общ преглед",groups:["Оферта и договор","Предаване и връщане","При промени и събития","Приключване"],names:["Оферта за наем","Потвърждение на оферта","Договор за наем","Анекс за удължаване","Приемо-предавателен протокол","Протокол за връщане","Транспортен протокол","Доклад за инцидент","Протокол за повреди","Протокол за престой","Протокол за замяна","Протокол за принадлежности","Окончателна справка за наема","Анекс за търговски условия","Опис на технически документи"]},
 en:{title:"Sample documents",note:"Sample forms in the selected language. Specific terms are agreed in the offer and contract. Legal review is required before signing.",view:"View PDF",download:"Download",all:"Full preview",groups:["Offer and agreement","Handover and return","Changes and events","Completion"],names:["Rental offer","Offer acceptance","Rental agreement","Extension addendum","Handover record","Return record","Transport record","Incident report","Damage record","Downtime record","Replacement record","Accessories record","Final rental statement","Commercial terms addendum","Technical documents checklist"]},
 el:{title:"Δείγματα εγγράφων",note:"Δείγματα στη γλώσσα που επιλέξατε. Οι όροι συμφωνούνται στην προσφορά και τη σύμβαση. Απαιτείται νομικός έλεγχος πριν την υπογραφή.",view:"Δείτε PDF",download:"Λήψη",all:"Πλήρης προεπισκόπηση",groups:["Προσφορά και σύμβαση","Παράδοση και επιστροφή","Αλλαγές και συμβάντα","Ολοκλήρωση"],names:["Προσφορά μίσθωσης","Αποδοχή προσφοράς","Σύμβαση μίσθωσης","Πρόσθετη πράξη παράτασης","Πρωτόκολλο παράδοσης","Πρωτόκολλο επιστροφής","Πρωτόκολλο μεταφοράς","Έκθεση συμβάντος","Πρωτόκολλο ζημιών","Πρωτόκολλο ακινησίας","Πρωτόκολλο αντικατάστασης","Πρωτόκολλο εξαρτημάτων","Τελική κατάσταση μίσθωσης","Πρόσθετη πράξη όρων","Κατάλογος τεχνικών εγγράφων"]},
 sr:{title:"Primeri dokumenata",note:"Primeri na izabranom jeziku. Uslovi se dogovaraju ponudom i ugovorom. Pre potpisivanja potreban je pravni pregled.",view:"Pogledaj PDF",download:"Preuzmi",all:"Ceo pregled",groups:["Ponuda i ugovor","Predaja i vraćanje","Promene i događaji","Završetak"],names:["Ponuda za najam","Prihvatanje ponude","Ugovor o najmu","Aneks produženja","Zapisnik o predaji","Zapisnik o vraćanju","Transportni zapisnik","Izveštaj o incidentu","Zapisnik o oštećenju","Zapisnik o zastoju","Zapisnik o zameni","Zapisnik o priboru","Konačni obračun najma","Aneks komercijalnih uslova","Popis tehničkih dokumenata"]}
};
const groups=[[0,1,2,3,13],[4,5,6,14],[7,8,9,10,11],[12]];
const disclosureCopy={bg:["Виж всички документи","Скрий документите"],en:["View all documents","Hide documents"],el:["Δείτε όλα τα έγγραφα","Απόκρυψη εγγράφων"],sr:["Pogledaj sve dokumente","Sakrij dokumente"]};

export function RentalDocumentLibrary({locale}:{locale:Locale}){
 const c=copy[locale];
 const base="/documents/rentals/"+locale+"/";
 return <div className={styles.library}>
  <header><h3>{c.title}</h3><p>{c.note}</p>
   <a href={base+"STAIGER_BG_Rental_Documents_Review.pdf"} target="_blank" rel="noopener noreferrer">{c.all} ↗</a>
  </header>
  <details className={styles.documentDisclosure}>
   <summary><span className={styles.whenClosed}>{disclosureCopy[locale][0]}</span><span className={styles.whenOpen}>{disclosureCopy[locale][1]}</span></summary>
   <div className={styles.documentCards}>
  {groups.map((indices,g)=><section key={g} className={styles.group}>
   <h4>{c.groups[g]}</h4>
   <div className={styles.grid}>{indices.map(i=>{
    const url=base+files[i]+".pdf";
    return <article className={styles.card} key={files[i]}>
     <h5>{c.names[i]}</h5>
     <div className={styles.actions}>
      <a href={url} target="_blank" rel="noopener noreferrer" aria-label={c.view+": "+c.names[i]}>{c.view} ↗</a>
      <a href={url} download aria-label={c.download+": "+c.names[i]}>{c.download} ↓</a>
     </div>
    </article>;
   })}</div>
  </section>)}
   </div>
  </details>
 </div>;
}

