import {documentLocale} from "./document-preview-language.ts";
const labels:Record<string,readonly [string,string,string]>={
 "Сервизен отчет": [
  "Service report",
  "Έκθεση σέρβις",
  "Servisni izveštaj"
 ],
 "Сервизен работен лист": [
  "Service worksheet",
  "Φύλλο εργασίας σέρβις",
  "Servisni radni list"
 ],
 "Сервизна история на машина": [
  "Machine service history",
  "Ιστορικό σέρβις μηχανήματος",
  "Servisna istorija mašine"
 ],
 "Архив на приключените обслужвания": [
  "Archive of completed services",
  "Αρχείο ολοκληρωμένων εργασιών",
  "Arhiva završenih servisa"
 ],
 "Сервизна документация": [
  "Service documentation",
  "Τεκμηρίωση σέρβις",
  "Servisna dokumentacija"
 ],
 "Основни данни": [
  "Basic information",
  "Βασικά στοιχεία",
  "Osnovni podaci"
 ],
 "Данни за поръчката": [
  "Order information",
  "Στοιχεία εντολής",
  "Podaci o nalogu"
 ],
 "Период": [
  "Period",
  "Περίοδος",
  "Period"
 ],
 "Планиран": [
  "Planned",
  "Προγραμματισμένο",
  "Planirano"
 ],
 "Реален": [
  "Actual",
  "Πραγματικό",
  "Stvarno"
 ],
 "Заявка": [
  "Request",
  "Αίτημα",
  "Zahtev"
 ],
 "Диагноза": [
  "Diagnosis",
  "Διάγνωση",
  "Dijagnoza"
 ],
 "Извършена работа": [
  "Work completed",
  "Εργασίες που εκτελέστηκαν",
  "Izvršeni radovi"
 ],
 "Части и консумативи": [
  "Parts and consumables",
  "Ανταλλακτικά και αναλώσιμα",
  "Delovi i potrošni materijal"
 ],
 "Бележки": [
  "Notes",
  "Σημειώσεις",
  "Napomene"
 ],
 "Сервизен чек": [
  "Service checklist",
  "Έλεγχος σέρβις",
  "Servisna kontrola"
 ],
 "Дейност": [
  "Activity",
  "Δραστηριότητα",
  "Aktivnost"
 ],
 "Изпълнено": [
  "Done",
  "Ολοκληρώθηκε",
  "Završeno"
 ],
 "Дата": [
  "Date",
  "Ημερομηνία",
  "Datum"
 ],
 "Резултат / бележка": [
  "Result / note",
  "Αποτέλεσμα / σημείωση",
  "Rezultat / napomena"
 ],
 "Екип": [
  "Team",
  "Ομάδα",
  "Tim"
 ],
 "Изпълнител": [
  "Technician",
  "Τεχνικός",
  "Izvršilac"
 ],
 "Изпълнил": [
  "Completed by",
  "Εκτελέστηκε από",
  "Izvršio"
 ],
 "Приел": [
  "Accepted by",
  "Παραλήφθηκε από",
  "Primio"
 ],
 "Машина": [
  "Machine",
  "Μηχάνημα",
  "Mašina"
 ],
 "Собственост": [
  "Internal",
  "Εσωτερικό",
  "Interno"
 ],
 "Клиент": [
  "Customer",
  "Πελάτης",
  "Klijent"
 ],
 "Обект": [
  "Site",
  "Τοποθεσία",
  "Lokacija"
 ],
 "Контакт": [
  "Contact",
  "Επαφή",
  "Kontakt"
 ],
 "Планиран период": [
  "Planned period",
  "Προγραμματισμένη περίοδος",
  "Planirani period"
 ],
 "Реален период": [
  "Actual period",
  "Πραγματική περίοδος",
  "Stvarni period"
 ],
 "Водещ техник": [
  "Lead technician",
  "Επικεφαλής τεχνικός",
  "Vodeći tehničar"
 ],
 "Техник": [
  "Technician",
  "Τεχνικός",
  "Tehničar"
 ],
 "Подпис": [
  "Signature",
  "Υπογραφή",
  "Potpis"
 ],
 "Код / сериен номер": [
  "Code / serial number",
  "Κωδικός / σειριακός αριθμός",
  "Kod / serijski broj"
 ],
 "Вид сервиз": [
  "Service mode",
  "Τύπος σέρβις",
  "Vrsta servisa"
 ],
 "Вид работа": [
  "Work type",
  "Είδος εργασίας",
  "Vrsta rada"
 ],
 "Планирано начало": [
  "Planned start",
  "Προγραμματισμένη έναρξη",
  "Planirani početak"
 ],
 "Зададени проверки и дейности": [
  "Assigned checks and activities",
  "Προγραμματισμένοι έλεγχοι",
  "Zadate provere i aktivnosti"
 ],
 "Отбележете изпълнените дейности. Запишете датата и резултата.": [
  "Mark completed activities and record the date and result.",
  "Σημειώστε τις ολοκληρωμένες εργασίες, την ημερομηνία και το αποτέλεσμα.",
  "Označite završene aktivnosti i upišite datum i rezultat."
 ],
 "№": [
  "No.",
  "Αρ.",
  "Br."
 ],
 "Готово": [
  "Done",
  "Έτοιμο",
  "Gotovo"
 ],
 "Допълнителни констатации": [
  "Additional findings",
  "Πρόσθετα ευρήματα",
  "Dodatna zapažanja"
 ],
 "Клиент / собственик": [
  "Customer / owner",
  "Πελάτης / ιδιοκτήτης",
  "Klijent / vlasnik"
 ],
 "Стационарен сервиз": [
  "Workshop service",
  "Σέρβις συνεργείου",
  "Radionički servis"
 ],
 "Мобилен сервиз": [
  "Mobile service",
  "Κινητό σέρβις",
  "Mobilni servis"
 ],
 "Чернова": [
  "Draft",
  "Πρόχειρο",
  "Nacrt"
 ],
 "Планирана": [
  "Planned",
  "Προγραμματισμένη",
  "Planirano"
 ],
 "В изпълнение": [
  "In progress",
  "Σε εξέλιξη",
  "U toku"
 ],
 "Приключена": [
  "Completed",
  "Ολοκληρωμένη",
  "Završeno"
 ],
 "Отказана": [
  "Cancelled",
  "Ακυρωμένη",
  "Otkazano"
 ],
 "Диагностика": [
  "Diagnostics",
  "Διαγνωστικός έλεγχος",
  "Dijagnostika"
 ],
 "Инспекция": [
  "Inspection",
  "Επιθεώρηση",
  "Inspekcija"
 ],
 "Ремонт": [
  "Repair",
  "Επισκευή",
  "Popravka"
 ],
 "Профилактика": [
  "Maintenance",
  "Συντήρηση",
  "Održavanje"
 ],
 "Въвеждане в експлоатация": [
  "Commissioning",
  "Θέση σε λειτουργία",
  "Puštanje u rad"
 ],
 "Друго": [
  "Other",
  "Άλλο",
  "Drugo"
 ],
 "Печат / Запази като PDF": [
  "Print / Save as PDF",
  "Εκτύπωση / Αποθήκευση PDF",
  "Štampaj / Sačuvaj kao PDF"
 ],
 "Към поръчката": [
  "Back to order",
  "Πίσω στην εντολή",
  "Nazad na nalog"
 ],
 "Към историята": [
  "Back to history",
  "Πίσω στο ιστορικό",
  "Nazad na istoriju"
 ],
 "Назад": [
  "Back",
  "Πίσω",
  "Nazad"
 ]
};
const extra:Record<string,readonly [string,string,string]>={
 "Приключено": [
  "Completed",
  "Ολοκληρώθηκε",
  "Završeno"
 ],
 "Резултат": [
  "Result",
  "Αποτέλεσμα",
  "Rezultat"
 ],
 "Издадено на": [
  "Issued on",
  "Εκδόθηκε στις",
  "Izdato"
 ],
 "Каталожен идентификатор": [
  "Catalogue identifier",
  "Αναγνωριστικό καταλόγου",
  "Identifikator kataloga"
 ],
 "Няма приключени обслужвания.": [
  "No completed services.",
  "Δεν υπάρχουν ολοκληρωμένα σέρβις.",
  "Nema završenih servisa."
 ],
 "Обслужване": [
  "Service",
  "Σέρβις",
  "Servis"
 ],
 "Назад": [
  "Back",
  "Πίσω",
  "Nazad"
 ]
};
const checklist:Record<string,readonly [string,string,string]>={
 "Проверка на нивото на двигателя": [
  "Check engine oil level",
  "Έλεγχος στάθμης λαδιού κινητήρα",
  "Provera nivoa motornog ulja"
 ],
 "Смяна на двигателно масло": [
  "Change engine oil",
  "Αλλαγή λαδιού κινητήρα",
  "Zamena motornog ulja"
 ],
 "Смяна на маслен филтър": [
  "Replace oil filter",
  "Αντικατάσταση φίλτρου λαδιού",
  "Zamena filtera ulja"
 ],
 "Проверка / смяна на въздушен филтър": [
  "Check / replace air filter",
  "Έλεγχος / αντικατάσταση φίλτρου αέρα",
  "Provera / zamena filtera vazduha"
 ],
 "Проверка / смяна на горивен филтър": [
  "Check / replace fuel filter",
  "Έλεγχος / αντικατάσταση φίλτρου καυσίμου",
  "Provera / zamena filtera goriva"
 ],
 "Проверка на хидравличното масло": [
  "Check hydraulic oil",
  "Έλεγχος υδραυλικού λαδιού",
  "Provera hidrauličnog ulja"
 ],
 "Проверка на хидравличната система": [
  "Check hydraulic system",
  "Έλεγχος υδραυλικού συστήματος",
  "Provera hidrauličnog sistema"
 ],
 "Смяна на хидравлично масло": [
  "Change hydraulic oil",
  "Αλλαγή υδραυλικού λαδιού",
  "Zamena hidrauličnog ulja"
 ],
 "Смяна на хидравличен филтър": [
  "Replace hydraulic filter",
  "Αντικατάσταση υδραυλικού φίλτρου",
  "Zamena hidrauličnog filtera"
 ],
 "Проверка за течове": [
  "Check for leaks",
  "Έλεγχος διαρροών",
  "Provera curenja"
 ],
 "Проверка на охладителната система": [
  "Check cooling system",
  "Έλεγχος συστήματος ψύξης",
  "Provera sistema hlađenja"
 ],
 "Проверка на акумулатора и зареждането": [
  "Check battery and charging",
  "Έλεγχος μπαταρίας και φόρτισης",
  "Provera baterije i punjenja"
 ],
 "Проверка на електрическата система": [
  "Check electrical system",
  "Έλεγχος ηλεκτρικού συστήματος",
  "Provera električnog sistema"
 ],
 "Гресиране на точките за смазване": [
  "Grease lubrication points",
  "Λίπανση σημείων λίπανσης",
  "Podmazivanje tačaka za podmazivanje"
 ],
 "Проверка на спирачките": [
  "Check brakes",
  "Έλεγχος φρένων",
  "Provera kočnica"
 ],
 "Проверка на гуми / вериги": [
  "Check tyres / tracks",
  "Έλεγχος ελαστικών / ερπυστριών",
  "Provera guma / gusenica"
 ],
 "Проверка на управление и аварийно спиране": [
  "Check controls and emergency stop",
  "Έλεγχος χειριστηρίων και έκτακτης διακοπής",
  "Provera upravljanja i hitnog zaustavljanja"
 ],
 "Оглед на конструкцията и закрепванията": [
  "Inspect structure and fixings",
  "Έλεγχος κατασκευής και στερεώσεων",
  "Pregled konstrukcije i pričvršćenja"
 ],
 "Проверка на защитите и сигнализацията": [
  "Check guards and signals",
  "Έλεγχος προστατευτικών και σημάτων",
  "Provera zaštite i signalizacije"
 ],
 "Функционална проба": [
  "Functional test",
  "Λειτουργική δοκιμή",
  "Funkcionalna proba"
 ],
 "Почистване и финален оглед": [
  "Cleaning and final inspection",
  "Καθαρισμός και τελικός έλεγχος",
  "Čišćenje i završni pregled"
 ]
};
export function serviceDocumentLabel(value:string,language:string):string {
 const locale=documentLocale(language);
 return locale==="bg"?value:(labels[value]??extra[value]??checklist[value])?.[({en:0,el:1,sr:2} as const)[locale]]??value;
}
