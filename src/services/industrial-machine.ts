import type { Locale } from "../config/locales";
import type { Machine, MachineDocument, MachineImage, MachineSpecification } from "../types/equipment";

export const machineExperienceCopy={
  bg:{overview:"Основни характеристики",enquiry:"Запитване за машината",email:"Изпрати запитване по имейл",call:"Обади се",mailHint:"Отваря имейл с избраната машина.",reference:"Код на обявата",description:"Описание",documents:"Техническа документация",documentsRequest:"Поискайте техническата документация при запитване.",related:"Още от категорията",all:"Всички в категорията",galleryHint:"Натиснете изображението за преглед и увеличение.",subject:"Запитване",intro:"Здравейте, интересувам се от следната машина:",sales:"Продажба",rentals:"Наем",request:"Моля, изпратете информация за наличността и условията."},
  en:{overview:"Key specifications",enquiry:"Enquire about this machine",email:"Send an email enquiry",call:"Call",mailHint:"Opens an email with the selected machine.",reference:"Listing code",description:"Description",documents:"Technical documentation",documentsRequest:"Request the technical documentation when enquiring.",related:"More from this category",all:"View all in this category",galleryHint:"Select an image to view and zoom.",subject:"Enquiry",intro:"Hello, I am interested in the following machine:",sales:"Sale",rentals:"Rental",request:"Please send information about availability and terms."},
  el:{overview:"Βασικά χαρακτηριστικά",enquiry:"Ερώτηση για το μηχάνημα",email:"Στείλτε email",call:"Καλέστε",mailHint:"Ανοίγει email με το επιλεγμένο μηχάνημα.",reference:"Κωδικός αγγελίας",description:"Περιγραφή",documents:"Τεχνική τεκμηρίωση",documentsRequest:"Ζητήστε την τεχνική τεκμηρίωση κατά την επικοινωνία.",related:"Περισσότερα από την κατηγορία",all:"Όλα στην κατηγορία",galleryHint:"Επιλέξτε εικόνα για προβολή και μεγέθυνση.",subject:"Αίτημα πληροφοριών",intro:"Γεια σας, ενδιαφέρομαι για το παρακάτω μηχάνημα:",sales:"Πώληση",rentals:"Ενοικίαση",request:"Παρακαλώ ενημερώστε με για τη διαθεσιμότητα και τους όρους."},
  sr:{overview:"Glavne karakteristike",enquiry:"Upit za mašinu",email:"Pošaljite upit emailom",call:"Pozovite",mailHint:"Otvara email sa izabranom mašinom.",reference:"Šifra oglasa",description:"Opis",documents:"Tehnička dokumentacija",documentsRequest:"Zatražite tehničku dokumentaciju prilikom upita.",related:"Još iz ove kategorije",all:"Sve iz kategorije",galleryHint:"Izaberite sliku za pregled i uvećanje.",subject:"Upit",intro:"Poštovani, interesuje me sledeća mašina:",sales:"Prodaja",rentals:"Iznajmljivanje",request:"Molim vas za informacije o dostupnosti i uslovima."},
} satisfies Record<Locale, Record<string,string>>;

// Prioritize known performance parameters without deriving or converting values.
const priorities = [
  /working_height|work_height|lifting_height|platform_height|работна височина|working height|ύψος εργασίας|radna visina/i,
  /load_capacity|lifting_capacity|payload|capacity|товароподемност|load capacity|ανυψωτική ικανότητα|nosivost/i,
  /outreach|horizontal_reach|side_reach|странично достигане|horizontal reach|πλευρική|bočni doseg/i,
  /working_radius|boom_length|дължина на основната стрела|boom length|μήκος βραχίονα|dužina strele/i,
];
export function highlightMachineSpecifications(specs: readonly MachineSpecification[]): MachineSpecification[] {
  const valid=specs.filter(spec=>spec.value!==null&&String(spec.value).trim()!==""&&spec.label.trim()!=="");
  const priority=(item:MachineSpecification)=>{const index=priorities.findIndex(pattern=>pattern.test(item.key+" "+item.label));return index<0?priorities.length:index;};
  return [...valid].sort((a,b)=>priority(a)-priority(b)).slice(0,4);
}

export function publicMachineImages(machine: Pick<Machine,"isDemonstration">, images: readonly MachineImage[]): MachineImage[] {
  // A demonstration record or marketing artwork must never stand in for an actual machine.
  return machine.isDemonstration ? [] : images.filter(image=>!image.demo&&!!image.src&&!image.src.startsWith("/images/demo/"));
}

export function relatedCatalogMachines(current: Pick<Machine,"id"|"kind"|"categoryId">, candidates: readonly Machine[]): Machine[] {
  const seen=new Set([current.id]);
  const result:Machine[]=[];
  for(const candidate of candidates) {
    if(candidate.kind!==current.kind||candidate.categoryId!==current.categoryId||candidate.isDemonstration||seen.has(candidate.id))continue;
    seen.add(candidate.id);
    result.push(candidate);
    if(result.length===3)break;
  }
  return result;
}

export function machineEnquiryHref(locale:Locale, machine:Pick<Machine,"id"|"kind"|"title">, code:string|undefined, email:string):string {
  const c=machineExperienceCopy[locale], title=machine.title.replace(/[\u0000-\u001f\u007f]+/g," ").trim().slice(0,240);
  const reference=(code||machine.id).replace(/[\u0000-\u001f\u007f]+/g," ").slice(0,120);
  const subject=c.subject+" — "+title;
  const body=[c.intro,title,c[machine.kind],c.reference+": "+reference,"",c.request].join("\r\n");
  return "mailto:"+email+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
}

export function publicMachineDocuments(documents:readonly MachineDocument[]):MachineDocument[] {
  const seen=new Set<string>();
  return documents.filter(doc=>{
    if(!doc.title.trim()||!doc.href||seen.has(doc.href)||/[\\\u0000-\u0020\u007f]/.test(doc.href))return false;
    let valid=doc.href.startsWith("/")&&!doc.href.startsWith("//");
    if(!valid) {
      try {const url=new URL(doc.href);valid=url.protocol==="https:"&&!url.username&&!url.password;}
      catch {valid=false;}
    }
    if(valid)seen.add(doc.href);
    return valid;
  });
}
