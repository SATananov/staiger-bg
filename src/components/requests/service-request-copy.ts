import type {Locale} from "@/config/locales";
export const serviceRequestCopy={
 bg:{
 title:"Заявка за сервиз",lead:"Опишете необходимото обслужване. Сервизният ни екип ще се свърже с вас за уточняване.",
 kind:"Вид заявка",kinds:["Профилактика","Ремонт","Диагностика","Преглед","Друго"],
 ownership:"Машината е",owners:["Закупена от STAIGER BG","Наета от STAIGER BG","Лична / друга машина"],
 mode:"Предпочитано обслужване",modes:["В базата в Кърджали","Мобилен сервиз"],
 model:"Модел / наименование",code:"Код или сериен номер (ако е известен)",description:"Описание на проблема или необходимата работа",
 city:"Град",address:"Адрес / обект",date:"Желана дата (по избор)",contact:"Контакт за обратна връзка",
 name:"Име / фирма",replyLanguage:"Предпочитан език за отговор",phone:"Телефон",email:"Имейл",contactHint:"Посочете телефон или имейл.",
 consent:"Съгласен съм STAIGER BG да използва предоставените данни за обработка на тази заявка и обратна връзка.",
 send:"Изпрати заявка",sending:"Изпращане…",success:"Заявката е изпратена",reference:"Номер на заявката",
 next:"Екипът ще се свърже с вас за уточняване на обслужването.",again:"Нова заявка",
 error:"Заявката не е потвърдена. Проверете данните и опитайте отново.",rate:"Твърде много заявки. Опитайте отново по-късно.",back:"Към сервиза",otherCity:"Въведете град / държава"
 },
 en:{
 title:"Service request",lead:"Describe the work needed. Our service team will contact you to discuss the next steps.",
 kind:"Request type",kinds:["Maintenance","Repair","Diagnostics","Inspection","Other"],
 ownership:"Machine source",owners:["Purchased from STAIGER BG","Rented from STAIGER BG","Personal / other machine"],
 mode:"Preferred service",modes:["Workshop in Kardzhali","Mobile service"],
 model:"Model / name",code:"Reference or serial number (if known)",description:"Issue or work required",
 city:"City",address:"Site / address",date:"Preferred date (optional)",contact:"Contact details",
 name:"Name / company",replyLanguage:"Preferred reply language",phone:"Phone",email:"Email",contactHint:"Provide a phone number or email.",
 consent:"I agree that STAIGER BG may use these details to process this request and contact me.",
 send:"Send request",sending:"Sending…",success:"Request sent",reference:"Request number",
 next:"Our team will contact you to discuss the service.",again:"New request",
 error:"The request was not confirmed. Check your details and try again.",rate:"Too many requests. Please try later.",back:"Back to service",otherCity:"Enter city / country"
 },
 el:{
 title:"Αίτημα σέρβις",lead:"Περιγράψτε την εργασία που χρειάζεται. Η ομάδα σέρβις θα επικοινωνήσει μαζί σας.",
 kind:"Τύπος αιτήματος",kinds:["Συντήρηση","Επισκευή","Διάγνωση","Έλεγχος","Άλλο"],
 ownership:"Προέλευση μηχανήματος",owners:["Αγορά από STAIGER BG","Μίσθωση από STAIGER BG","Προσωπικό / άλλο"],
 mode:"Προτιμώμενο σέρβις",modes:["Συνεργείο στο Κάρτζαλι","Κινητό σέρβις"],
 model:"Μοντέλο / ονομασία",code:"Κωδικός ή σειριακός αριθμός (αν είναι γνωστός)",description:"Πρόβλημα ή απαιτούμενη εργασία",
 city:"Πόλη",address:"Διεύθυνση / χώρος",date:"Επιθυμητή ημερομηνία (προαιρετικά)",contact:"Στοιχεία επικοινωνίας",
 name:"Όνομα / εταιρεία",replyLanguage:"Γλώσσα απάντησης",phone:"Τηλέφωνο",email:"Email",contactHint:"Δώστε τηλέφωνο ή email.",
 consent:"Συμφωνώ να χρησιμοποιήσει η STAIGER BG τα στοιχεία για την επεξεργασία του αιτήματος και την επικοινωνία.",
 send:"Αποστολή αιτήματος",sending:"Αποστολή…",success:"Το αίτημα εστάλη",reference:"Αριθμός αιτήματος",
 next:"Η ομάδα μας θα επικοινωνήσει μαζί σας.",again:"Νέο αίτημα",
 error:"Το αίτημα δεν επιβεβαιώθηκε. Ελέγξτε τα στοιχεία και δοκιμάστε ξανά.",rate:"Πολλά αιτήματα. Δοκιμάστε αργότερα.",back:"Προς το σέρβις",otherCity:"Εισαγάγετε πόλη / χώρα"
 },
 sr:{
 title:"Zahtev za servis",lead:"Opišite potrebne radove. Naš servisni tim će vas kontaktirati.",
 kind:"Vrsta zahteva",kinds:["Održavanje","Popravka","Dijagnostika","Pregled","Drugo"],
 ownership:"Poreklo mašine",owners:["Kupljena od STAIGER BG","Iznajmljena od STAIGER BG","Lična / druga mašina"],
 mode:"Željeni servis",modes:["Radionica u Krdžaliju","Mobilni servis"],
 model:"Model / naziv",code:"Kod ili serijski broj (ako je poznat)",description:"Opis problema ili potrebnih radova",
 city:"Grad",address:"Adresa / lokacija",date:"Željeni datum (opciono)",contact:"Kontakt podaci",
 name:"Ime / firma",replyLanguage:"Željeni jezik odgovora",phone:"Telefon",email:"Email",contactHint:"Navedite telefon ili email.",
 consent:"Saglasan sam da STAIGER BG koristi podatke za obradu zahteva i kontakt.",
 send:"Pošalji zahtev",sending:"Slanje…",success:"Zahtev je poslat",reference:"Broj zahteva",
 next:"Naš tim će vas kontaktirati radi dogovora.",again:"Novi zahtev",
 error:"Zahtev nije potvrđen. Proverite podatke i pokušajte ponovo.",rate:"Previše zahteva. Pokušajte kasnije.",back:"Nazad na servis",otherCity:"Unesite grad / državu"
 }
} satisfies Record<Locale,Record<string,string|string[]>>;
