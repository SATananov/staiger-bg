import type { Locale } from "../../config/locales.ts";

const messages: Record<string, readonly [string,string,string]> = {
  "Оперативни запитвания": ["Incoming requests","Εισερχόμενα αιτήματα","Dolazni zahtevi"],
  "Заявки за наем": ["Rental requests","Αιτήματα ενοικίασης","Zahtevi za najam"],
  "Сервизни заявки": ["Service requests","Αιτήματα σέρβις","Servisni zahtevi"],
  "Клиентски запитвания": ["Customer enquiries","Αιτήματα πελατών","Upiti klijenata"],
  "Табло": [
    "Dashboard",
    "Πίνακας",
    "Kontrolna tabla"
  ],
  "Машини": [
    "Machines",
    "Μηχανήματα",
    "Mašine"
  ],
  "Снимки на каталога": ["Catalogue photos","Φωτογραφίες καταλόγου","Fotografije kataloga"],
  "Всички машини": [
    "All machines",
    "Όλα τα μηχανήματα",
    "Sve mašine"
  ],
  "Продажба": [
    "Sales",
    "Πώληση",
    "Prodaja"
  ],
  "Под наем": [
    "Rentals",
    "Μίσθωση",
    "Iznajmljivanje"
  ],
  "Категории и спецификации": [
    "Categories and specifications",
    "Κατηγορίες και προδιαγραφές",
    "Kategorije i specifikacije"
  ],
  "Наличност": [
    "Availability",
    "Διαθεσιμότητα",
    "Dostupnost"
  ],
  "Документи и медии": [
    "Documents and media",
    "Έγγραφα και πολυμέσα",
    "Dokumenti i mediji"
  ],
  "Медиен център": [
    "Media centre",
    "Κέντρο πολυμέσων",
    "Medijski centar"
  ],
  "Медийно студио": [
    "Media studio",
    "Στούντιο πολυμέσων",
    "Medijski studio"
  ],
  "Технически документи": [
    "Technical documents",
    "Τεχνικά έγγραφα",
    "Tehnički dokumenti"
  ],
  "Деловодство": [
    "Registry",
    "Πρωτόκολλο",
    "Pisarnica"
  ],
  "Служебен регистър": [
    "Staff register",
    "Υπηρεσιακό μητρώο",
    "Službeni registar"
  ],
  "Бизнес дейности": [
    "Business activities",
    "Επιχειρηματικές δραστηριότητες",
    "Poslovne aktivnosti"
  ],
  "Клиентски оферти и договори": [
    "Client quotes and agreements",
    "Προσφορές και συμβάσεις πελατών",
    "Ponude i ugovori sa klijentima"
  ],
  "Клиенти": [
    "Customers",
    "Πελάτες",
    "Klijenti"
  ],
  "Сервиз": [
    "Service",
    "Σέρβις",
    "Servis"
  ],
  "Транспорт": [
    "Transport",
    "Μεταφορές",
    "Transport"
  ],
  "Проекти": [
    "Projects",
    "Έργα",
    "Projekti"
  ],
  "Уебсайт": [
    "Website",
    "Ιστότοπος",
    "Veb-sajt"
  ],
  "Страници": [
    "Pages",
    "Σελίδες",
    "Stranice"
  ],
  "Преводи": [
    "Translations",
    "Μεταφράσεις",
    "Prevodi"
  ],
  "Запитвания": [
    "Inquiries",
    "Αιτήματα",
    "Upiti"
  ],
  "Наследен каталог": [
    "Legacy catalog",
    "Παλαιός κατάλογος",
    "Nasleđeni katalog"
  ],
  "Преглед на импорта": [
    "Import review",
    "Έλεγχος εισαγωγής",
    "Pregled uvoza"
  ],
  "Пакети": [
    "Batches",
    "Παρτίδες",
    "Paketi"
  ],
  "Изходни записи": [
    "Source records",
    "Εγγραφές πηγής",
    "Izvorni zapisi"
  ],
  "Кандидати за дубликати": [
    "Duplicate candidates",
    "Πιθανά διπλότυπα",
    "Mogući duplikati"
  ],
  "Спецификации": [
    "Specifications",
    "Προδιαγραφές",
    "Specifikacije"
  ],
  "Липсваща информация": [
    "Missing information",
    "Ελλιπείς πληροφορίες",
    "Podaci koji nedostaju"
  ],
  "Преглед на медии": [
    "Media review",
    "Έλεγχος πολυμέσων",
    "Pregled medija"
  ],
  "Търговски данни": [
    "Commercial data",
    "Εμπορικά δεδομένα",
    "Komercijalni podaci"
  ],
  "Опашка за публикация": [
    "Publication queue",
    "Ουρά δημοσίευσης",
    "Red za objavu"
  ],
  "История": [
    "History",
    "Ιστορικό",
    "Istorija"
  ],
  "Оценка на хранилището": [
    "Storage assessment",
    "Αξιολόγηση αποθήκευσης",
    "Procena skladišta"
  ],
  "Системна администрация": [
    "System administration",
    "Διαχείριση συστήματος",
    "Administracija sistema"
  ],
  "Служители": [
    "Staff",
    "Προσωπικό",
    "Zaposleni"
  ],
  "Одитна история": [
    "Audit history",
    "Ιστορικό ελέγχου",
    "Revizijska istorija"
  ],
  "Настройки": [
    "Settings",
    "Ρυθμίσεις",
    "Podešavanja"
  ],
  "Администрация": [
    "Administration",
    "Διαχείριση",
    "Administracija"
  ],
  "АДМИНИСТРАЦИЯ": [
    "ADMINISTRATION",
    "ΔΙΑΧΕΙΡΙΣΗ",
    "ADMINISTRACIJA"
  ],
  "Затвори навигацията": [
    "Close navigation",
    "Κλείσιμο πλοήγησης",
    "Zatvori navigaciju"
  ],
  "Отвори навигацията": [
    "Open navigation",
    "Άνοιγμα πλοήγησης",
    "Otvori navigaciju"
  ],
  "Моят профил": [
    "My profile",
    "Το προφίλ μου",
    "Moj profil"
  ],
  "Активиране на профил": [
    "Activate profile",
    "Ενεργοποίηση προφίλ",
    "Aktivacija profila"
  ],
  "Главен администратор": [
    "System administrator",
    "Διαχειριστής συστήματος",
    "Glavni administrator"
  ],
  "Защитен служебен достъп": [
    "Secure staff access",
    "Ασφαλής πρόσβαση προσωπικού",
    "Zaštićeni službeni pristup"
  ],
  "Изход": [
    "Sign out",
    "Έξοδος",
    "Odjava"
  ],
  "Разгъни менюто": [
    "Expand menu",
    "Ανάπτυξη μενού",
    "Proširi meni"
  ],
  "Свий менюто": [
    "Collapse menu",
    "Σύμπτυξη μενού",
    "Skupi meni"
  ],
  "Административна навигация": [
    "Admin navigation",
    "Πλοήγηση διαχείρισης",
    "Administrativna navigacija"
  ],
  "Навигационен път": [
    "Breadcrumbs",
    "Διαδρομή πλοήγησης",
    "Putanja navigacije"
  ],
  "STAIGER BG · защитена администрация": [
    "STAIGER BG · secure administration",
    "STAIGER BG · ασφαλής διαχείριση",
    "STAIGER BG · zaštićena administracija"
  ],
  "Език на интерфейса": [
    "Interface language",
    "Γλώσσα περιβάλλοντος",
    "Jezik interfejsa"
  ],
  "Клиентски досиета и служебни контакти.": [
    "Customer records and staff contacts.",
    "Φάκελοι πελατών και υπηρεσιακές επαφές.",
    "Dosijei klijenata i službeni kontakti."
  ],
  "+ Нов клиент": [
    "+ New customer",
    "+ Νέος πελάτης",
    "+ Novi klijent"
  ],
  "Клиентското досие е изтрито окончателно.": [
    "Customer record permanently deleted.",
    "Ο φάκελος πελάτη διαγράφηκε οριστικά.",
    "Dosije klijenta je trajno obrisan."
  ],
  "Търсене": [
    "Search",
    "Αναζήτηση",
    "Pretraga"
  ],
  "Държава": [
    "Country",
    "Χώρα",
    "Država"
  ],
  "Всички държави": [
    "All countries",
    "Όλες οι χώρες",
    "Sve države"
  ],
  "Други държави": [
    "Other countries",
    "Άλλες χώρες",
    "Druge države"
  ],
  "Вид": [
    "Type",
    "Τύπος",
    "Vrsta"
  ],
  "Всички": [
    "All",
    "Όλα",
    "Sve"
  ],
  "Фирми": [
    "Companies",
    "Εταιρείες",
    "Firme"
  ],
  "Физически лица": [
    "Individuals",
    "Φυσικά πρόσωπα",
    "Fizička lica"
  ],
  "Състояние": [
    "Status",
    "Κατάσταση",
    "Status"
  ],
  "Активни": [
    "Active",
    "Ενεργά",
    "Aktivni"
  ],
  "Архивирани": [
    "Archived",
    "Αρχειοθετημένα",
    "Arhivirani"
  ],
  "Взаимоотношения": [
    "Relationships",
    "Σχέσεις",
    "Odnosi"
  ],
  "Отговорен служител": [
    "Assigned staff",
    "Υπεύθυνος υπάλληλος",
    "Odgovorni zaposleni"
  ],
  "Не е възложен": [
    "Unassigned",
    "Χωρίς ανάθεση",
    "Nije dodeljen"
  ],
  "Недостъпен служител": [
    "Unavailable staff member",
    "Μη διαθέσιμος υπάλληλος",
    "Nedostupan zaposleni"
  ],
  "Търси": [
    "Search",
    "Αναζήτηση",
    "Traži"
  ],
  "Изчисти": [
    "Clear",
    "Εκκαθάριση",
    "Očisti"
  ],
  "Клиент": [
    "Customer",
    "Πελάτης",
    "Klijent"
  ],
  "Клиентска база": [
    "Customer register",
    "Μητρώο πελατών",
    "Registar klijenata"
  ],
  "Няма клиенти за избраните критерии.": [
    "No customers match these filters.",
    "Δεν υπάρχουν πελάτες για αυτά τα κριτήρια.",
    "Nema klijenata za izabrane kriterijume."
  ],
  "Вид / рег. номер": [
    "Type / registration no.",
    "Τύπος / αριθμός μητρώου",
    "Vrsta / registarski broj"
  ],
  "Контакти": [
    "Contacts",
    "Επαφές",
    "Kontakti"
  ],
  "Местоположение": [
    "Location",
    "Τοποθεσία",
    "Lokacija"
  ],
  "Отговорник": [
    "Assignee",
    "Υπεύθυνος",
    "Odgovorno lice"
  ],
  "Архивиран": [
    "Archived",
    "Αρχειοθετημένος",
    "Arhiviran"
  ],
  "Активен": [
    "Active",
    "Ενεργός",
    "Aktivan"
  ],
  "Действия": [
    "Actions",
    "Ενέργειες",
    "Radnje"
  ],
  "Отвори": [
    "Open",
    "Άνοιγμα",
    "Otvori"
  ],
  "Възстанови": [
    "Restore",
    "Επαναφορά",
    "Vrati"
  ],
  "Архивирай": [
    "Archive",
    "Αρχειοθέτηση",
    "Arhiviraj"
  ],
  "Изтрий": [
    "Delete",
    "Διαγραφή",
    "Obriši"
  ],
  "Предишна": [
    "Previous",
    "Προηγούμενη",
    "Prethodna"
  ],
  "Следваща": [
    "Next",
    "Επόμενη",
    "Sledeća"
  ],
  "Страница": [
    "Page",
    "Σελίδα",
    "Stranica"
  ],
  "01. Държава на клиента": [
    "01. Customer country",
    "01. Χώρα πελάτη",
    "01. Država klijenta"
  ],
  "Изберете държава": [
    "Select country",
    "Επιλέξτε χώρα",
    "Izaberite državu"
  ],
  "Друга държава": [
    "Other country",
    "Άλλη χώρα",
    "Druga država"
  ],
  "Наименование на държавата": [
    "Country name",
    "Όνομα χώρας",
    "Naziv države"
  ],
  "Основни данни": [
    "Basic information",
    "Βασικά στοιχεία",
    "Osnovni podaci"
  ],
  "Вид клиент": [
    "Customer type",
    "Τύπος πελάτη",
    "Vrsta klijenta"
  ],
  "Фирма": [
    "Company",
    "Εταιρεία",
    "Firma"
  ],
  "Физическо лице": [
    "Individual",
    "Φυσικό πρόσωπο",
    "Fizičko lice"
  ],
  "Фирмено наименование": [
    "Company name",
    "Επωνυμία εταιρείας",
    "Naziv firme"
  ],
  "Име и фамилия": [
    "Full name",
    "Ονοματεπώνυμο",
    "Ime i prezime"
  ],
  "Вид взаимоотношения": [
    "Relationship type",
    "Τύπος σχέσης",
    "Vrsta odnosa"
  ],
  "Отговорен служител на Щайгер БГ": [
    "STAIGER BG assigned staff",
    "Υπεύθυνος υπάλληλος STAIGER BG",
    "Odgovorni zaposleni STAIGER BG"
  ],
  "Адрес и фирмени данни": [
    "Address and company details",
    "Διεύθυνση και εταιρικά στοιχεία",
    "Adresa i podaci firme"
  ],
  "Област / регион": [
    "State / region",
    "Περιφέρεια / περιοχή",
    "Oblast / region"
  ],
  "Населено място": [
    "City / town",
    "Πόλη / οικισμός",
    "Naseljeno mesto"
  ],
  "Пощенски код": [
    "Postal code",
    "Ταχυδρομικός κώδικας",
    "Poštanski broj"
  ],
  "Изберете или въведете": [
    "Select or enter",
    "Επιλέξτε ή εισαγάγετε",
    "Izaberite ili unesite"
  ],
  "Търсене или ръчно въвеждане": [
    "Search or enter manually",
    "Αναζήτηση ή χειροκίνητη εισαγωγή",
    "Pretražite ili unesite ručno"
  ],
  "За тази държава въведете региона ръчно.": [
    "Enter the region manually for this country.",
    "Εισαγάγετε χειροκίνητα την περιοχή για αυτή τη χώρα.",
    "Za ovu državu unesite region ručno."
  ],
  "Изберете населено място или въведете кода ръчно.": [
    "Select a town or enter the code manually.",
    "Επιλέξτε οικισμό ή εισαγάγετε τον κώδικα χειροκίνητα.",
    "Izaberite mesto ili unesite broj ručno."
  ],
  "Предложения": [
    "Suggestions",
    "Προτάσεις",
    "Predlozi"
  ],
  "Улица, номер и адрес": [
    "Street, number and address",
    "Οδός, αριθμός και διεύθυνση",
    "Ulica, broj i adresa"
  ],
  "Представляващ (МОЛ)": [
    "Legal representative",
    "Νόμιμος εκπρόσωπος",
    "Zakonski zastupnik"
  ],
  "Основни контакти на клиента": [
    "Primary customer contacts",
    "Κύρια στοιχεία επικοινωνίας πελάτη",
    "Glavni kontakti klijenta"
  ],
  "Имейл": [
    "Email",
    "Email",
    "E-pošta"
  ],
  "Телефон": [
    "Phone",
    "Τηλέφωνο",
    "Telefon"
  ],
  "Телефон (с международен код)": [
    "Phone (with country code)",
    "Τηλέφωνο (με διεθνή κωδικό)",
    "Telefon (sa međunarodnim pozivnim brojem)"
  ],
  "Допълнителни лица за контакт при клиента": [
    "Additional customer contacts",
    "Πρόσθετες επαφές πελάτη",
    "Dodatne kontakt osobe klijenta"
  ],
  "Добавете лице за контакт, ако е необходимо.": [
    "Add a contact if needed.",
    "Προσθέστε επαφή εάν χρειάζεται.",
    "Dodajte kontakt ako je potrebno."
  ],
  "Лице за контакт": [
    "Contact person",
    "Υπεύθυνος επικοινωνίας",
    "Kontakt osoba"
  ],
  "Премахни": [
    "Remove",
    "Αφαίρεση",
    "Ukloni"
  ],
  "Име": [
    "Name",
    "Όνομα",
    "Ime"
  ],
  "Длъжност": [
    "Position",
    "Θέση",
    "Pozicija"
  ],
  "+ Добави лице за контакт": [
    "+ Add contact",
    "+ Προσθήκη επαφής",
    "+ Dodaj kontakt"
  ],
  "Търговски предпочитания": [
    "Commercial preferences",
    "Εμπορικές προτιμήσεις",
    "Komercijalne preference"
  ],
  "Предпочитан език за кореспонденция": [
    "Preferred correspondence language",
    "Προτιμώμενη γλώσσα αλληλογραφίας",
    "Željeni jezik prepiske"
  ],
  "Предпочитана валута": [
    "Preferred currency",
    "Προτιμώμενο νόμισμα",
    "Željena valuta"
  ],
  "Предпочитан начин за контакт": [
    "Preferred contact method",
    "Προτιμώμενος τρόπος επικοινωνίας",
    "Željeni način kontakta"
  ],
  "Интерес към": [
    "Interested in",
    "Ενδιαφέρεται για",
    "Zainteresovan za"
  ],
  "Служебни бележки": [
    "Internal notes",
    "Εσωτερικές σημειώσεις",
    "Službene beleške"
  ],
  "Бележки": [
    "Notes",
    "Σημειώσεις",
    "Beleške"
  ],
  "Запазване…": [
    "Saving…",
    "Αποθήκευση…",
    "Čuvanje…"
  ],
  "Запази промените": [
    "Save changes",
    "Αποθήκευση αλλαγών",
    "Sačuvaj izmene"
  ],
  "Създай клиент": [
    "Create customer",
    "Δημιουργία πελάτη",
    "Kreiraj klijenta"
  ],
  "Възможни дубликати": [
    "Possible duplicates",
    "Πιθανά διπλότυπα",
    "Mogući duplikati"
  ],
  "Проверих записите. Това е отделен клиент.": [
    "I checked the records. This is a separate customer.",
    "Έλεγξα τις εγγραφές. Πρόκειται για διαφορετικό πελάτη.",
    "Proverio sam zapise. Ovo je zaseban klijent."
  ],
  "Покажи предложения за ": [
    "Show suggestions for ",
    "Εμφάνιση προτάσεων για ",
    "Prikaži predloge za "
  ],
  "Няма предложения. Може да въведете стойност ръчно.": [
    "No suggestions. You can enter a value manually.",
    "Δεν υπάρχουν προτάσεις. Μπορείτε να εισαγάγετε τιμή χειροκίνητα.",
    "Nema predloga. Možete uneti vrednost ručno."
  ],
  "При смяна на държавата проверете адреса, фирмените номера и телефона. Въведените данни се запазват за преглед.": [
    "When changing country, review the address, company identifiers and phone. Entered data is retained for review.",
    "Αν αλλάξετε χώρα, ελέγξτε τη διεύθυνση, τα εταιρικά στοιχεία και το τηλέφωνο. Τα δεδομένα διατηρούνται για έλεγχο.",
    "Pri promeni države proverite adresu, brojeve firme i telefon. Uneti podaci ostaju za pregled."
  ],
  "Клиентско досие": [
    "Customer record",
    "Φάκελος πελάτη",
    "Dosije klijenta"
  ],
  "← Към клиенти": [
    "← Back to customers",
    "← Προς πελάτες",
    "← Nazad na klijente"
  ],
  "Данни и контакти": [
    "Details and contacts",
    "Στοιχεία και επαφές",
    "Podaci i kontakti"
  ],
  "Управление на записа": [
    "Record management",
    "Διαχείριση εγγραφής",
    "Upravljanje zapisom"
  ],
  "Окончателно изтриване": [
    "Permanent deletion",
    "Οριστική διαγραφή",
    "Trajno brisanje"
  ],
  "Изтрий окончателно": [
    "Delete permanently",
    "Οριστική διαγραφή",
    "Trajno obriši"
  ],
  "Архивирай клиента": [
    "Archive customer",
    "Αρχειοθέτηση πελάτη",
    "Arhiviraj klijenta"
  ],
  "Възстанови клиента": [
    "Restore customer",
    "Επαναφορά πελάτη",
    "Vrati klijenta"
  ],
  "Служител": [
    "Staff member",
    "Υπάλληλος",
    "Zaposleni"
  ],
  "Деловодител": [
    "Registry officer",
    "Υπάλληλος πρωτοκόλλου",
    "Pisarnica"
  ],
  "Редактор": [
    "Editor",
    "Συντάκτης",
    "Urednik"
  ],
  "Администратор": [
    "Administrator",
    "Διαχειριστής",
    "Administrator"
  ],
  "Собственик": [
    "Owner",
    "Ιδιοκτήτης",
    "Vlasnik"
  ],
  "Неизвестна роля": [
    "Unknown role",
    "Άγνωστος ρόλος",
    "Nepoznata uloga"
  ],
  "Не е посочен": [
    "Not specified",
    "Δεν ορίστηκε",
    "Nije navedeno"
  ],
  "Не е посочена": [
    "Not specified",
    "Δεν ορίστηκε",
    "Nije navedena"
  ],
  "Без предпочитание": [
    "No preference",
    "Χωρίς προτίμηση",
    "Bez preference"
  ],
  "Български": [
    "Bulgarian",
    "Βουλγαρικά",
    "Bugarski"
  ],
  "Гръцки": [
    "Greek",
    "Ελληνικά",
    "Grčki"
  ],
  "Сръбски": [
    "Serbian",
    "Σερβικά",
    "Srpski"
  ],
  "Английски": [
    "English",
    "Αγγλικά",
    "Engleski"
  ],
  "Потенциален клиент": [
    "Prospect",
    "Δυνητικός πελάτης",
    "Potencijalni klijent"
  ],
  "Настоящ клиент": [
    "Existing customer",
    "Υφιστάμενος πελάτης",
    "Postojeći klijent"
  ],
  "Партньор": [
    "Partner",
    "Συνεργάτης",
    "Partner"
  ],
  "Продажби": [
    "Sales",
    "Πωλήσεις",
    "Prodaja"
  ],
  "Наеми": [
    "Rentals",
    "Μισθώσεις",
    "Najam"
  ],
  "ЕИК / БУЛСТАТ": [
    "EIK / BULSTAT",
    "EIK / BULSTAT",
    "EIK / BULSTAT"
  ],
  "ДДС номер": [
    "VAT number",
    "Αριθμός ΦΠΑ",
    "PDV broj"
  ],
  "Регистрационен номер (Γ.Ε.ΜΗ.)": [
    "Registration number (G.E.MI.)",
    "Αριθμός Γ.Ε.ΜΗ.",
    "Registracioni broj (G.E.MI.)"
  ],
  "Данъчен номер (ΑΦΜ / EL)": [
    "Tax number (AFM / EL)",
    "ΑΦΜ / EL",
    "Poreski broj (AFM / EL)"
  ],
  "Регистрационен номер (матични број)": [
    "Registration number (matični broj)",
    "Αριθμός μητρώου (matični broj)",
    "Matični broj"
  ],
  "Данъчен номер (ПИБ)": [
    "Tax number (PIB)",
    "Φορολογικός αριθμός (PIB)",
    "Poreski broj (PIB)"
  ],
  "Регистрационен номер": [
    "Registration number",
    "Αριθμός μητρώου",
    "Registracioni broj"
  ],
  "Данъчен / ДДС номер": [
    "Tax / VAT number",
    "Φορολογικός αριθμός / ΦΠΑ",
    "Poreski / PDV broj"
  ],
  "EL + 9 цифри или 9 цифри": [
    "EL + 9 digits or 9 digits",
    "EL + 9 ψηφία ή 9 ψηφία",
    "EL + 9 cifara ili 9 cifara"
  ],
  "9 цифри": [
    "9 digits",
    "9 ψηφία",
    "9 cifara"
  ],
  "Държава на клиента": [
    "Customer country",
    "Χώρα πελάτη",
    "Država klijenta"
  ],
  "Основни контакти": [
    "Primary contacts",
    "Κύριες επαφές",
    "Glavni kontakti"
  ],
  "Нов клиент": [
    "New customer",
    "Νέος πελάτης",
    "Novi klijent"
  ],
  "Към клиенти": [
    "Back to customers",
    "Προς πελάτες",
    "Nazad na klijente"
  ],
  "Име, ЕИК, номер, телефон или имейл": [
    "Name, registration, number, phone or email",
    "Όνομα, μητρώο, αριθμός, τηλέφωνο ή email",
    "Ime, registracija, broj, telefon ili e-pošta"
  ],
  "Клиентската база временно не е достъпна. Опитайте отново.": [
    "Customer register temporarily unavailable. Try again.",
    "Το μητρώο πελατών δεν είναι προσωρινά διαθέσιμο. Δοκιμάστε ξανά.",
    "Registar klijenata je privremeno nedostupan. Pokušajte ponovo."
  ],
  "Списъкът с отговорни служители временно не е достъпен.": [
    "Staff list temporarily unavailable.",
    "Η λίστα προσωπικού δεν είναι προσωρινά διαθέσιμη.",
    "Lista zaposlenih je privremeno nedostupna."
  ],
  "← Предишна": [
    "← Previous",
    "← Προηγούμενη",
    "← Prethodna"
  ],
  "Следваща →": [
    "Next →",
    "Επόμενη →",
    "Sledeća →"
  ],
  "Адресни предложения от": [
    "Address suggestions from",
    "Προτάσεις διευθύνσεων από",
    "Predlozi adresa iz"
  ],
  ". Проверете точния адрес. Държави и кодове от": [
    ". Check the exact address. Countries and codes from",
    ". Ελέγξτε την ακριβή διεύθυνση. Χώρες και κωδικοί από",
    ". Proverite tačnu adresu. Države i kodovi iz"
  ],
  "и": [
    "and",
    "και",
    "i"
  ],
  "и (архивиран)": [
    "and (archived)",
    "και (αρχειοθετημένος)",
    "i (arhiviran)"
  ],
  "Клиентът е създаден успешно.": [
    "Customer created successfully.",
    "Ο πελάτης δημιουργήθηκε επιτυχώς.",
    "Klijent je uspešno kreiran."
  ],
  "Клиентските данни са запазени.": [
    "Customer details saved.",
    "Τα στοιχεία πελάτη αποθηκεύτηκαν.",
    "Podaci klijenta su sačuvani."
  ],
  "Клиентът е преместен в архива.": [
    "Customer archived.",
    "Ο πελάτης αρχειοθετήθηκε.",
    "Klijent je arhiviran."
  ],
  "Клиентът е възстановен.": [
    "Customer restored.",
    "Ο πελάτης επανήλθε.",
    "Klijent je vraćen."
  ],
  "Друг служител е променил досието. Проверете актуалните данни.": [
    "Another staff member changed the record. Review current data.",
    "Άλλος υπάλληλος άλλαξε τον φάκελο. Ελέγξτε τα τρέχοντα στοιχεία.",
    "Drugi zaposleni je izmenio dosije. Proverite trenutne podatke."
  ],
  "Изтриването е отказано. Проверете правата, версията и зависимостите.": [
    "Deletion refused. Check permissions, version and dependencies.",
    "Η διαγραφή απορρίφθηκε. Ελέγξτε δικαιώματα, έκδοση και εξαρτήσεις.",
    "Brisanje je odbijeno. Proverite prava, verziju i zavisnosti."
  ],
  "Действието не е валидно.": [
    "Invalid action.",
    "Μη έγκυρη ενέργεια.",
    "Nevažeća radnja."
  ],
  "Действието не беше извършено. Опитайте отново.": [
    "Action failed. Try again.",
    "Η ενέργεια απέτυχε. Δοκιμάστε ξανά.",
    "Radnja nije izvršena. Pokušajte ponovo."
  ],
  "Досието не е достъпно.": [
    "Record unavailable.",
    "Ο φάκελος δεν είναι διαθέσιμος.",
    "Dosije nije dostupan."
  ],
  "Да възстановим ли клиента?": [
    "Restore this customer?",
    "Να επανέλθει ο πελάτης;",
    "Vratiti klijenta?"
  ],
  "Да архивираме ли клиента?": [
    "Archive this customer?",
    "Να αρχειοθετηθεί ο πελάτης;",
    "Arhivirati klijenta?"
  ],
  "Да изтрием ли окончателно това досие?": [
    "Permanently delete this record?",
    "Να διαγραφεί οριστικά ο φάκελος;",
    "Trajno obrisati ovaj dosije?"
  ],
  "Клиентът е архивиран. Възстановете го, ако е необходима редакция.": [
    "Customer archived. Restore to edit.",
    "Ο πελάτης είναι αρχειοθετημένος. Επαναφέρετε για επεξεργασία.",
    "Klijent je arhiviran. Vratite ga radi izmene."
  ],
  "Архивирането запазва данните и историята, но скрива клиента от активния списък.": [
    "Archiving keeps data and history and removes the customer from the active list.",
    "Η αρχειοθέτηση διατηρεί τα στοιχεία και το ιστορικό και αφαιρεί τον πελάτη από την ενεργή λίστα.",
    "Arhiviranje čuva podatke i istoriju i uklanja klijenta iz aktivne liste."
  ],
  "Възстановяването връща клиента в активния списък.": [
    "Restoring returns the customer to the active list.",
    "Η επαναφορά επιστρέφει τον πελάτη στην ενεργή λίστα.",
    "Vraćanje prikazuje klijenta na aktivnoj listi."
  ],
  "Необратимо действие. Използвайте само когато няма зависими данни или задължение за съхранение. Одитното събитие остава.": [
    "This cannot be undone. Use only if there are no dependent records or retention obligations. The audit event remains.",
    "Δεν αναιρείται. Χρησιμοποιήστε το μόνο χωρίς εξαρτώμενα στοιχεία ή υποχρέωση διατήρησης. Το συμβάν ελέγχου παραμένει.",
    "Ovo je nepovratno. Koristite samo bez zavisnih podataka ili obaveze čuvanja. Revizijski događaj ostaje."
  ],
  "Въведете номера на клиента без КЛ- и водещите нули": [
    "Enter the customer number without the prefix or leading zeros",
    "Εισαγάγετε τον αριθμό πελάτη χωρίς πρόθεμα και αρχικά μηδενικά",
    "Unesite broj klijenta bez prefiksa i početnih nula"
  ],
  "История на клиента": [
    "Customer history",
    "Ιστορικό πελάτη",
    "Istorija klijenta"
  ],
  "Няма действия на тази страница.": [
    "No actions on this page.",
    "Δεν υπάρχουν ενέργειες σε αυτή τη σελίδα.",
    "Nema radnji na ovoj stranici."
  ],
  "Дата и час": [
    "Date and time",
    "Ημερομηνία και ώρα",
    "Datum i vreme"
  ],
  "Извършил": [
    "Performed by",
    "Εκτελέστηκε από",
    "Izvršio"
  ],
  "Действие": [
    "Action",
    "Ενέργεια",
    "Radnja"
  ],
  "Историята временно не е достъпна.": [
    "History temporarily unavailable.",
    "Το ιστορικό δεν είναι προσωρινά διαθέσιμο.",
    "Istorija je privremeno nedostupna."
  ],
  "Редакцията временно не е достъпна.": [
    "Editing temporarily unavailable.",
    "Η επεξεργασία δεν είναι προσωρινά διαθέσιμη.",
    "Izmena je privremeno nedostupna."
  ],
  "Формулярът временно не е достъпен. Опитайте отново.": [
    "Form temporarily unavailable. Try again.",
    "Η φόρμα δεν είναι προσωρινά διαθέσιμη. Δοκιμάστε ξανά.",
    "Obrazac je privremeno nedostupan. Pokušajte ponovo."
  ],
  "Раздели на клиентското досие": [
    "Customer record sections",
    "Ενότητες φακέλου πελάτη",
    "Odeljci dosijea klijenta"
  ],
  "Представляващ": [
    "Representative",
    "Εκπρόσωπος",
    "Zastupnik"
  ],
  "Адрес": [
    "Address",
    "Διεύθυνση",
    "Adresa"
  ],
  "Език": [
    "Language",
    "Γλώσσα",
    "Jezik"
  ],
  "Валута": [
    "Currency",
    "Νόμισμα",
    "Valuta"
  ],
  "Предпочитан контакт": [
    "Preferred contact",
    "Προτιμώμενη επαφή",
    "Željeni kontakt"
  ],
  "Интерес": [
    "Interest",
    "Ενδιαφέρον",
    "Interesovanje"
  ],
  "Проверете основните данни, контактите и търговските предпочитания.": [
    "Check the basic details, contacts and commercial preferences.",
    "Ελέγξτε τα βασικά στοιχεία, τις επαφές και τις εμπορικές προτιμήσεις.",
    "Proverite osnovne podatke, kontakte i komercijalne preference."
  ],
  "Проверката за дублирани клиенти временно не е достъпна. Опитайте отново.": [
    "Duplicate check temporarily unavailable. Try again.",
    "Ο έλεγχος διπλοτύπων δεν είναι διαθέσιμος. Δοκιμάστε ξανά.",
    "Provera duplikata je privremeno nedostupna. Pokušajte ponovo."
  ],
  "Открити са сходни клиентски записи. Проверете ги, преди да запазите.": [
    "Similar customer records found. Review them before saving.",
    "Βρέθηκαν παρόμοιοι πελάτες. Ελέγξτε τους πριν την αποθήκευση.",
    "Pronađeni su slični klijenti. Proverite ih pre čuvanja."
  ],
  "Проверете въведените данни, формата на данъчния номер за избраната държава и отговорния служител.": [
    "Check the data, tax number format for the selected country and assigned staff.",
    "Ελέγξτε τα στοιχεία, τη μορφή φορολογικού αριθμού και τον υπεύθυνο υπάλληλο.",
    "Proverite podatke, format poreskog broja i odgovornog zaposlenog."
  ],
  "Не получихме потвърждение за записа. Проверете списъка с клиенти, преди да опитате отново.": [
    "Save was not confirmed. Check the customer list before trying again.",
    "Δεν επιβεβαιώθηκε η αποθήκευση. Ελέγξτε τη λίστα πριν δοκιμάσετε ξανά.",
    "Čuvanje nije potvrđeno. Proverite listu klijenata pre ponovnog pokušaja."
  ],
  "Вече има клиент с този регистрационен номер. Потърсете го, включително в архива.": [
    "A customer with this registration number already exists. Search including archived records.",
    "Υπάρχει πελάτης με αυτόν τον αριθμό. Αναζητήστε και στο αρχείο.",
    "Klijent sa ovim brojem već postoji. Pretražite i arhivu."
  ],
  "Записът е променен от друг служител. Отворете актуалното досие, преди да запазите отново.": [
    "Another staff member changed this record. Open the latest version before saving.",
    "Άλλος υπάλληλος άλλαξε την εγγραφή. Ανοίξτε την τρέχουσα έκδοση.",
    "Drugi zaposleni je izmenio zapis. Otvorite aktuelnu verziju."
  ],
  "Нямате право да извършите това действие.": [
    "You do not have permission for this action.",
    "Δεν έχετε δικαίωμα για αυτή την ενέργεια.",
    "Nemate pravo za ovu radnju."
  ],
  "Проверете въведените данни и отговорния служител.": [
    "Check the data and assigned staff.",
    "Ελέγξτε τα στοιχεία και τον υπεύθυνο υπάλληλο.",
    "Proverite podatke i odgovornog zaposlenog."
  ],
  "Записът не беше запазен. Опитайте отново.": [
    "Record was not saved. Try again.",
    "Η εγγραφή δεν αποθηκεύτηκε. Δοκιμάστε ξανά.",
    "Zapis nije sačuvan. Pokušajte ponovo."
  ],
  "Работни известия": [
    "Work notifications",
    "Υπηρεσιακές ειδοποιήσεις",
    "Poslovna obaveštenja"
  ],
  "Известия": [
    "Notifications",
    "Ειδοποιήσεις",
    "Obaveštenja"
  ],
  "Лични предпочитания": [
    "Personal preferences",
    "Προσωπικές προτιμήσεις",
    "Lične preference"
  ],
  "Сигурност": [
    "Security",
    "Ασφάλεια",
    "Bezbednost"
  ],
  "Фирмени данни": [
    "Company details",
    "Εταιρικά στοιχεία",
    "Podaci firme"
  ],
  "Статистика": [
    "Statistics",
    "Στατιστικά",
    "Statistika"
  ],
  "Персонализирайте работната си среда.": [
    "Personalize your workspace.",
    "Προσαρμόστε τον χώρο εργασίας σας.",
    "Prilagodite radno okruženje."
  ],
  "Предпочитанията се запазват в този браузър.": [
    "Preferences are saved in this browser.",
    "Οι προτιμήσεις αποθηκεύονται σε αυτό το πρόγραμμα περιήγησης.",
    "Preference se čuvaju u ovom pregledaču."
  ],
  "Външен вид": [
    "Appearance",
    "Εμφάνιση",
    "Izgled"
  ],
  "Разстояние между елементите": [
    "Element spacing",
    "Απόσταση στοιχείων",
    "Razmak elemenata"
  ],
  "Стандартно": [
    "Standard",
    "Κανονικό",
    "Standardno"
  ],
  "Компактно": [
    "Compact",
    "Συμπαγές",
    "Kompaktno"
  ],
  "Записи на страница (служители и история)": [
    "Records per page (staff and history)",
    "Εγγραφές ανά σελίδα (προσωπικό και ιστορικό)",
    "Zapisi po stranici (zaposleni i istorija)"
  ],
  "Формат на датата": [
    "Date format",
    "Μορφή ημερομηνίας",
    "Format datuma"
  ],
  "Стандартен": [
    "Standard",
    "Κανονικό",
    "Standardni"
  ],
  "Кратък": [
    "Short",
    "Σύντομο",
    "Kratak"
  ],
  "Брояч в горното меню": [
    "Top menu counter",
    "Μετρητής στο επάνω μενού",
    "Brojač u gornjem meniju"
  ],
  "Показвай": [
    "Show",
    "Εμφάνιση",
    "Prikaži"
  ],
  "Скрий": [
    "Hide",
    "Απόκρυψη",
    "Sakrij"
  ],
  "Известията остават достъпни и когато броячът е скрит.": [
    "Notifications remain available when the counter is hidden.",
    "Οι ειδοποιήσεις παραμένουν διαθέσιμες όταν ο μετρητής κρύβεται.",
    "Obaveštenja ostaju dostupna kada je brojač skriven."
  ],
  "Към известията": [
    "Go to notifications",
    "Προς ειδοποιήσεις",
    "Do obaveštenja"
  ],
  "Запази предпочитанията": [
    "Save preferences",
    "Αποθήκευση προτιμήσεων",
    "Sačuvaj preference"
  ],
  "Моят профил и сигурност": [
    "My profile and security",
    "Το προφίλ και η ασφάλειά μου",
    "Moj profil i bezbednost"
  ],
  "Двустепенна защита потвърдена за текущата сесия": [
    "Two-factor protection verified for this session",
    "Η προστασία δύο παραγόντων επιβεβαιώθηκε για αυτή τη συνεδρία",
    "Dvofaktorska zaštita potvrđena za ovu sesiju"
  ],
  "Сигурност на профила": [
    "Profile security",
    "Ασφάλεια προφίλ",
    "Bezbednost profila"
  ],
  "Смяна на паролата": [
    "Change password",
    "Αλλαγή κωδικού",
    "Promena lozinke"
  ],
  "Запази фирмените данни": [
    "Save company details",
    "Αποθήκευση εταιρικών στοιχείων",
    "Sačuvaj podatke firme"
  ],
  "Фирмено лого": [
    "Company logo",
    "Εταιρικό λογότυπο",
    "Logo firme"
  ],
  "Текущо фирмено лого": [
    "Current company logo",
    "Τρέχον εταιρικό λογότυπο",
    "Trenutni logo firme"
  ],
  "Персонализирано": [
    "Custom",
    "Προσαρμοσμένο",
    "Prilagođeno"
  ],
  "Оригинално": [
    "Original",
    "Πρωτότυπο",
    "Originalno"
  ],
  "МОЛ / представляващ": [
    "Legal representative",
    "Νόμιμος εκπρόσωπος",
    "Zakonski zastupnik"
  ],
  "Настройките са запазени.": [
    "Settings saved.",
    "Οι ρυθμίσεις αποθηκεύτηκαν.",
    "Podešavanja su sačuvana."
  ],
  "Фирменото лого е запазено.": [
    "Company logo saved.",
    "Το λογότυπο αποθηκεύτηκε.",
    "Logo firme je sačuvan."
  ],
  "Оригиналното фирмено лого е възстановено.": [
    "Original logo restored.",
    "Το αρχικό λογότυπο επανήλθε.",
    "Originalni logo je vraćen."
  ],
  "Бързи действия": [
    "Quick actions",
    "Γρήγορες ενέργειες",
    "Brze radnje"
  ],
  "Добавяне на документ": [
    "Add document",
    "Προσθήκη εγγράφου",
    "Dodaj dokument"
  ],
  "Досиета от предишния каталог": [
    "Records from the previous catalog",
    "Φάκελοι προηγούμενου καταλόγου",
    "Dosijei prethodnog kataloga"
  ],
  "Достъпът е удостоверен": [
    "Access verified",
    "Η πρόσβαση επιβεβαιώθηκε",
    "Pristup je potvrđen"
  ],
  "Други машинни досиета": [
    "Other machine records",
    "Άλλοι φάκελοι μηχανημάτων",
    "Ostali dosijei mašina"
  ],
  "За преглед": [
    "In review",
    "Προς έλεγχο",
    "Na pregledu"
  ],
  "Излизането не беше потвърдено. Сесията може да е активна; опитайте отново чрез бутона „Изход“.": [
    "Sign-out was not confirmed. Your session may still be active. Try signing out again.",
    "Η έξοδος δεν επιβεβαιώθηκε. Η συνεδρία μπορεί να είναι ενεργή. Δοκιμάστε ξανά.",
    "Odjava nije potvrđena. Sesija možda još traje. Pokušajte ponovo."
  ],
  "Източници на каталога": [
    "Catalog sources",
    "Πηγές καταλόγου",
    "Izvori kataloga"
  ],
  "Машинни досиета · всички": [
    "Machine records · all",
    "Φάκελοι μηχανημάτων · όλοι",
    "Dosijei mašina · svi"
  ],
  "Машинни чернови": [
    "Machine drafts",
    "Πρόχειρα μηχανημάτων",
    "Nacrti mašina"
  ],
  "Медии за преглед": [
    "Media for review",
    "Πολυμέσα προς έλεγχο",
    "Mediji za pregled"
  ],
  "Наличност неизвестна": [
    "Availability unknown",
    "Άγνωστη διαθεσιμότητα",
    "Dostupnost nepoznata"
  ],
  "Неизвестната наличност е отделна от потвърдена наличност. Историческите импортни записи се преглеждат през „Наследен каталог“.": [
    "Unknown availability is tracked separately from confirmed availability. Historical imports are reviewed in the legacy catalog.",
    "Η άγνωστη διαθεσιμότητα διακρίνεται από την επιβεβαιωμένη. Οι παλιές εισαγωγές ελέγχονται στον παλαιό κατάλογο.",
    "Nepoznata dostupnost se vodi odvojeno od potvrđene. Istorijski uvozi se pregledaju u nasleđenom katalogu."
  ],
  "Нова машина": [
    "New machine",
    "Νέο μηχάνημα",
    "Nova mašina"
  ],
  "Общ преглед на каталога": [
    "Catalog overview",
    "Επισκόπηση καταλόγου",
    "Pregled kataloga"
  ],
  "Общ преглед на машините, офертите и дейността.": [
    "Overview of machines, offers and activity.",
    "Επισκόπηση μηχανημάτων, προσφορών και δραστηριότητας.",
    "Pregled mašina, ponuda i aktivnosti."
  ],
  "Отворете библиотеката и качете PDF": [
    "Open the library and upload a PDF",
    "Ανοίξτε τη βιβλιοθήκη και ανεβάστε PDF",
    "Otvorite biblioteku i otpremite PDF"
  ],
  "Оферти за наем": [
    "Rental offers",
    "Προσφορές μίσθωσης",
    "Ponude za najam"
  ],
  "Оферти за продажба": [
    "Sales offers",
    "Προσφορές πώλησης",
    "Ponude za prodaju"
  ],
  "Потвърдени като налични": [
    "Confirmed available",
    "Επιβεβαιωμένα διαθέσιμα",
    "Potvrđeno dostupno"
  ],
  "Прегледайте и управлявайте офертите": [
    "Review and manage offers",
    "Ελέγξτε και διαχειριστείτε προσφορές",
    "Pregledajte i upravljajte ponudama"
  ],
  "Публикувани машини": [
    "Published machines",
    "Δημοσιευμένα μηχανήματα",
    "Objavljene mašine"
  ],
  "Публикувани наеми": [
    "Published rentals",
    "Δημοσιευμένες μισθώσεις",
    "Objavljeni najmovi"
  ],
  "Публикувани продажби": [
    "Published sales",
    "Δημοσιευμένες πωλήσεις",
    "Objavljene prodaje"
  ],
  "Създайте машинно досие": [
    "Create a machine record",
    "Δημιουργήστε φάκελο μηχανήματος",
    "Kreirajte dosije mašine"
  ],
  "Тестовите и наследените данни остават достъпни през отделните работни области; този общ преглед не представя исторически стойности като потвърдени текущи данни.": [
    "Test and legacy data remain available in their respective workspaces. Historical values are not presented as confirmed current data here.",
    "Τα δοκιμαστικά και παλαιά δεδομένα παραμένουν στους αντίστοιχους χώρους. Οι ιστορικές τιμές δεν εμφανίζονται ως επιβεβαιωμένα τρέχοντα δεδομένα.",
    "Testni i nasleđeni podaci ostaju u svojim radnim prostorima. Istorijske vrednosti ovde nisu potvrđeni trenutni podaci."
  ],
  "Чернови на продажби": [
    "Sales drafts",
    "Πρόχειρα πωλήσεων",
    "Nacrti prodaja"
  ],
  "Чернови наеми": [
    "Rental drafts",
    "Πρόχειρα μισθώσεων",
    "Nacrti najmova"
  ],
  "Активност в момента": [
    "Current activity",
    "Τρέχουσα δραστηριότητα",
    "Trenutna aktivnost"
  ],
  "Зареждане на статистиката…": [
    "Loading statistics…",
    "Φόρτωση στατιστικών…",
    "Učitavanje statistike…"
  ],
  "Посещения днес": [
    "Visits today",
    "Επισκέψεις σήμερα",
    "Današnje posete"
  ],
  "Посещения онлайн": [
    "Online visits",
    "Ενεργές επισκέψεις",
    "Aktivne posete"
  ],
  "През последните 5 минути": [
    "In the last 5 minutes",
    "Τα τελευταία 5 λεπτά",
    "U poslednjih 5 minuta"
  ],
  "Приблизителен брой активни раздели": [
    "Approximate active tabs",
    "Κατά προσέγγιση ενεργές καρτέλες",
    "Približan broj aktivnih kartica"
  ],
  "Приблизителен брой за деня": [
    "Approximate daily count",
    "Κατά προσέγγιση ημερήσιος αριθμός",
    "Približan dnevni broj"
  ],
  "Служители онлайн": [
    "Staff online",
    "Προσωπικό σε σύνδεση",
    "Zaposleni na mreži"
  ],
  "Служители с достъп": [
    "Staff with access",
    "Προσωπικό με πρόσβαση",
    "Zaposleni sa pristupom"
  ],
  "Статистиката временно не е достъпна.": [
    "Statistics temporarily unavailable.",
    "Τα στατιστικά δεν είναι προσωρινά διαθέσιμα.",
    "Statistika je privremeno nedostupna."
  ],
  "Статистиката не е включена": [
    "Statistics are disabled",
    "Τα στατιστικά είναι απενεργοποιημένα",
    "Statistika je isključena"
  ],
  "Няма записи.": [
    "No records.",
    "Δεν υπάρχουν εγγραφές.",
    "Nema zapisa."
  ],
  "Текущ брой записи.": [
    "Current record count.",
    "Τρέχων αριθμός εγγραφών.",
    "Trenutni broj zapisa."
  ],
  "Данните са налични": [
    "Data available",
    "Τα δεδομένα είναι διαθέσιμα",
    "Podaci su dostupni"
  ],
  "Зареждане": [
    "Loading",
    "Φόρτωση",
    "Učitavanje"
  ],
  "Няма записи": [
    "No records",
    "Δεν υπάρχουν εγγραφές",
    "Nema zapisa"
  ],
  "Данните не са достъпни": [
    "Data unavailable",
    "Τα δεδομένα δεν είναι διαθέσιμα",
    "Podaci nisu dostupni"
  ],
  "Неуспешно зареждане": [
    "Loading failed",
    "Η φόρτωση απέτυχε",
    "Učitavanje nije uspelo"
  ],
  "Достъпът е отказан": [
    "Access denied",
    "Δεν επιτρέπεται η πρόσβαση",
    "Pristup odbijen"
  ],
  "Модулът предстои": [
    "Module planned",
    "Η ενότητα έχει προγραμματιστεί",
    "Modul je u pripremi"
  ],
  "Данните са налични.": [
    "Data available.",
    "Τα δεδομένα είναι διαθέσιμα.",
    "Podaci su dostupni."
  ],
  "Моля, изчакайте.": [
    "Please wait.",
    "Παρακαλώ περιμένετε.",
    "Sačekajte."
  ],
  "Няма записи за показване.": [
    "No records to display.",
    "Δεν υπάρχουν εγγραφές για εμφάνιση.",
    "Nema zapisa za prikaz."
  ],
  "Данните временно не са достъпни.": [
    "Data temporarily unavailable.",
    "Τα δεδομένα δεν είναι προσωρινά διαθέσιμα.",
    "Podaci su privremeno nedostupni."
  ],
  "Опитайте отново.": [
    "Try again.",
    "Δοκιμάστε ξανά.",
    "Pokušajte ponovo."
  ],
  "Профилът ви няма необходимите права.": [
    "Your account lacks the required permissions.",
    "Το προφίλ σας δεν έχει τα απαιτούμενα δικαιώματα.",
    "Vaš nalog nema potrebna prava."
  ],
  "Функцията все още не е достъпна.": [
    "This feature is not available yet.",
    "Η λειτουργία δεν είναι ακόμη διαθέσιμη.",
    "Funkcija još nije dostupna."
  ],
  "КАТАЛОГ И МАШИННИ ДОСИЕТА": [
    "CATALOG AND MACHINE RECORDS",
    "ΚΑΤΑΛΟΓΟΣ ΚΑΙ ΦΑΚΕΛΟΙ ΜΗΧΑΝΗΜΑΤΩΝ",
    "KATALOG I DOSIJEI MAŠINA"
  ],
  "Архивирани машини": [
    "Archived machines",
    "Αρχειοθετημένα μηχανήματα",
    "Arhivirane mašine"
  ],
  "Изберете досие за оферта за продажба.": [
    "Select a record for a sales offer.",
    "Επιλέξτε φάκελο για προσφορά πώλησης.",
    "Izaberite dosije za ponudu prodaje."
  ],
  "Изберете досие за оферта за наем.": [
    "Select a record for a rental offer.",
    "Επιλέξτε φάκελο για προσφορά μίσθωσης.",
    "Izaberite dosije za ponudu najma."
  ],
  "Намерете машина и отворете досието ѝ за работа.": [
    "Find a machine and open its record.",
    "Βρείτε μηχάνημα και ανοίξτε τον φάκελό του.",
    "Pronađite mašinu i otvorite njen dosije."
  ],
  "Списъкът с машини временно не е достъпен.": [
    "Machine list temporarily unavailable.",
    "Η λίστα μηχανημάτων δεν είναι προσωρινά διαθέσιμη.",
    "Lista mašina je privremeno nedostupna."
  ],
  "Заглавие, модел или инвентарен №": [
    "Title, model or inventory number",
    "Τίτλος, μοντέλο ή αριθμός απογραφής",
    "Naslov, model ili inventarski broj"
  ],
  "Оферта": [
    "Offer",
    "Προσφορά",
    "Ponuda"
  ],
  "Наем": [
    "Rental",
    "Μίσθωση",
    "Najam"
  ],
  "Източник": [
    "Source",
    "Πηγή",
    "Izvor"
  ],
  "Импортирано от стария сайт": [
    "Imported from the old website",
    "Εισαγωγή από τον παλιό ιστότοπο",
    "Uvezeno sa starog sajta"
  ],
  "Друг източник": [
    "Other source",
    "Άλλη πηγή",
    "Drugi izvor"
  ],
  "На страница": [
    "Per page",
    "Ανά σελίδα",
    "Po stranici"
  ],
  "Допълнителни филтри и сортиране": [
    "Additional filters and sorting",
    "Πρόσθετα φίλτρα και ταξινόμηση",
    "Dodatni filteri i sortiranje"
  ],
  "Категория": [
    "Category",
    "Κατηγορία",
    "Kategorija"
  ],
  "Всички категории": [
    "All categories",
    "Όλες οι κατηγορίες",
    "Sve kategorije"
  ],
  "Производител": [
    "Manufacturer",
    "Κατασκευαστής",
    "Proizvođač"
  ],
  "Всички производители": [
    "All manufacturers",
    "Όλοι οι κατασκευαστές",
    "Svi proizvođači"
  ],
  "Идентичност": [
    "Identity",
    "Ταυτότητα",
    "Identitet"
  ],
  "Публикация": [
    "Publication",
    "Δημοσίευση",
    "Objava"
  ],
  "Подреди по": [
    "Sort by",
    "Ταξινόμηση κατά",
    "Sortiraj po"
  ],
  "Последна промяна": [
    "Last updated",
    "Τελευταία αλλαγή",
    "Poslednja izmena"
  ],
  "Инвентарен №": [
    "Inventory no.",
    "Αρ. απογραφής",
    "Inventarski broj"
  ],
  "Модел": [
    "Model",
    "Μοντέλο",
    "Model"
  ],
  "Преглед": [
    "Review",
    "Έλεγχος",
    "Pregled"
  ],
  "Посока": [
    "Direction",
    "Κατεύθυνση",
    "Smer"
  ],
  "Намаляваща": [
    "Descending",
    "Φθίνουσα",
    "Opadajuće"
  ],
  "Нарастваща": [
    "Ascending",
    "Αύξουσα",
    "Rastuće"
  ],
  "Приложи филтрите": [
    "Apply filters",
    "Εφαρμογή φίλτρων",
    "Primeni filtere"
  ],
  "Изчисти филтрите": [
    "Clear filters",
    "Εκκαθάριση φίλτρων",
    "Očisti filtere"
  ],
  "архивирани досиета": [
    "archived records",
    "αρχειοθετημένοι φάκελοι",
    "arhivirani dosijei"
  ],
  "машинни досиета": [
    "machine records",
    "φάκελοι μηχανημάτων",
    "dosijei mašina"
  ],
  " по зададените критерии": [
    " matching filters",
    " με τα επιλεγμένα κριτήρια",
    " prema izabranim kriterijumima"
  ],
  "Изглед на каталога": [
    "Catalog view",
    "Προβολή καταλόγου",
    "Prikaz kataloga"
  ],
  "Таблица": [
    "Table",
    "Πίνακας",
    "Tabela"
  ],
  "Карти": [
    "Cards",
    "Κάρτες",
    "Kartice"
  ],
  "Част от имената за филтрите временно липсват; наличните машини остават видими.": [
    "Some filter names are temporarily unavailable. Machines remain visible.",
    "Ορισμένα ονόματα φίλτρων δεν είναι διαθέσιμα. Τα μηχανήματα παραμένουν ορατά.",
    "Neki nazivi filtera privremeno nedostaju. Mašine ostaju vidljive."
  ],
  "Временен преглед": [
    "Provisional preview",
    "Προσωρινή προεπισκόπηση",
    "Privremeni pregled"
  ],
  "Няма налична снимка": [
    "No image available",
    "Δεν υπάρχει εικόνα",
    "Nema dostupne slike"
  ],
  "Отвори досието": [
    "Open record",
    "Άνοιγμα φακέλου",
    "Otvori dosije"
  ],
  "Каталог с машинни досиета": [
    "Machine records catalog",
    "Κατάλογος φακέλων μηχανημάτων",
    "Katalog dosijea mašina"
  ],
  "Няма машини по зададените критерии.": [
    "No machines match these filters.",
    "Δεν υπάρχουν μηχανήματα για αυτά τα κριτήρια.",
    "Nema mašina za izabrane kriterijume."
  ],
  "Снимка": [
    "Image",
    "Εικόνα",
    "Slika"
  ],
  "Няма снимка": [
    "No image",
    "Χωρίς εικόνα",
    "Nema slike"
  ],
  "Машина": [
    "Machine",
    "Μηχάνημα",
    "Mašina"
  ],
  "Продажба / наем": [
    "Sale / rental",
    "Πώληση / μίσθωση",
    "Prodaja / najam"
  ],
  "Страници на каталога": [
    "Catalog pages",
    "Σελίδες καταλόγου",
    "Stranice kataloga"
  ],
  "Първа": [
    "First",
    "Πρώτη",
    "Prva"
  ],
  "Последна": [
    "Last",
    "Τελευταία",
    "Poslednja"
  ],
  "от": [
    "of",
    "από",
    "od"
  ],
  "Не е определено": [
    "Undetermined",
    "Δεν έχει οριστεί",
    "Nije određeno"
  ],
  "Работоспособна": [
    "Operational",
    "Λειτουργικό",
    "Ispravna"
  ],
  "За профилактика / В сервиз": [
    "Under maintenance",
    "Σε συντήρηση",
    "Na servisu"
  ],
  "Изведена от употреба": [
    "Retired",
    "Εκτός χρήσης",
    "Povučena iz upotrebe"
  ],
  "Непроверена": [
    "Unverified",
    "Ανεπιβεβαίωτη",
    "Neproverena"
  ],
  "Временна": [
    "Provisional",
    "Προσωρινή",
    "Privremena"
  ],
  "Потвърдена": [
    "Confirmed",
    "Επιβεβαιωμένη",
    "Potvrđena"
  ],
  "Спорна": [
    "Disputed",
    "Αμφισβητούμενη",
    "Sporna"
  ],
  "Чернова": [
    "Draft",
    "Πρόχειρο",
    "Nacrt"
  ],
  "Одобрена": [
    "Approved",
    "Εγκεκριμένη",
    "Odobrena"
  ],
  "Отхвърлена": [
    "Rejected",
    "Απορριφθείσα",
    "Odbijena"
  ],
  "Публикувана": [
    "Published",
    "Δημοσιευμένη",
    "Objavljena"
  ],
  "Свалена от публикация": [
    "Unpublished",
    "Αποδημοσιευμένη",
    "Uklonjena iz objave"
  ],
  "Оттеглена": [
    "Withdrawn",
    "Αποσυρμένη",
    "Povučena"
  ],
  "Налична": [
    "Available",
    "Διαθέσιμο",
    "Dostupna"
  ],
  "Резервирана": [
    "Reserved",
    "Κρατημένο",
    "Rezervisana"
  ],
  "Наeта": [
    "Rented",
    "Μισθωμένο",
    "Iznajmljena"
  ],
  "Наета": [
    "Rented",
    "Μισθωμένο",
    "Iznajmljena"
  ],
  "Неналична": [
    "Unavailable",
    "Μη διαθέσιμο",
    "Nedostupna"
  ],
  "Продадена": [
    "Sold",
    "Πωλημένο",
    "Prodata"
  ],
  "Неизвестна": [
    "Unknown",
    "Άγνωστο",
    "Nepoznata"
  ],
  "Временно недостъпни": [
    "Temporarily unavailable",
    "Προσωρινά μη διαθέσιμο",
    "Privremeno nedostupno"
  ],
  "Без активна оферта": [
    "No active offer",
    "Χωρίς ενεργή προσφορά",
    "Bez aktivne ponude"
  ],
  "Изписвания по език": [
    "Names by language",
    "Ονόματα ανά γλώσσα",
    "Nazivi po jeziku"
  ],
  "Въведете желаното изписване за всеки език. При празно поле се показва оригиналното име.": [
    "Enter a name for each language. Empty fields display the original name.",
    "Εισαγάγετε το όνομα για κάθε γλώσσα. Τα κενά πεδία εμφανίζουν το αρχικό όνομα.",
    "Unesite naziv za svaki jezik. Prazna polja prikazuju originalni naziv."
  ],
  "Архивирай досието": [
    "Archive record",
    "Αρχειοθέτηση φακέλου",
    "Arhiviraj dosije"
  ],
  "Без промяна": [
    "No change",
    "Χωρίς αλλαγή",
    "Bez promene"
  ],
  "Българският текст се редактира в общия преглед. Другите езици са показани без генериране или презаписване.": [
    "Edit Bulgarian text in Overview. Other languages are shown as stored.",
    "Το βουλγαρικό κείμενο αλλάζει στην επισκόπηση. Οι άλλες γλώσσες εμφανίζονται όπως αποθηκεύτηκαν.",
    "Bugarski tekst se uređuje u pregledu. Ostali jezici se prikazuju kako su sačuvani."
  ],
  "Включен": [
    "Enabled",
    "Ενεργό",
    "Uključeno"
  ],
  "Включи в записването": [
    "Include in save",
    "Συμπερίληψη στην αποθήκευση",
    "Uključi u čuvanje"
  ],
  "Временна визуализация само за администрацията. Снимката не е одобрена като основна и няма да бъде публикувана автоматично.": [
    "Temporary admin preview. The image is not approved as the main image and will not be published automatically.",
    "Προσωρινή προεπισκόπηση διαχείρισης. Η εικόνα δεν έχει εγκριθεί ως κύρια και δεν θα δημοσιευτεί αυτόματα.",
    "Privremeni administrativni pregled. Slika nije odobrena kao glavna i neće biti automatski objavljena."
  ],
  "Галерия": [
    "Gallery",
    "Συλλογή",
    "Galerija"
  ],
  "ДДС": [
    "VAT",
    "ΦΠΑ",
    "PDV"
  ],
  "Да": [
    "Yes",
    "Ναι",
    "Da"
  ],
  "Достъпно само за Owner и Administrator.": [
    "Available only to Owner and Administrator.",
    "Διαθέσιμο μόνο για Owner και Administrator.",
    "Dostupno samo za Owner i Administrator."
  ],
  "Единица": [
    "Unit",
    "Μονάδα",
    "Jedinica"
  ],
  "ЗАДЪЛЖИТЕЛНА": [
    "REQUIRED",
    "ΥΠΟΧΡΕΩΤΙΚΟ",
    "OBAVEZNO"
  ],
  "За всяка размерност въведете стойност и мерна единица. Оставете двете празни, за да запазите записаните данни.": [
    "Enter a value and unit for each dimension. Leave both blank to retain saved data.",
    "Εισαγάγετε τιμή και μονάδα για κάθε διάσταση. Αφήστε και τα δύο κενά για διατήρηση των δεδομένων.",
    "Unesite vrednost i jedinicu za svaku dimenziju. Ostavite oba prazna da zadržite podatke."
  ],
  "За тази категория още няма дефинирани спецификации.": [
    "No specifications are defined for this category yet.",
    "Δεν έχουν οριστεί προδιαγραφές για αυτή την κατηγορία.",
    "Za ovu kategoriju još nema definisanih specifikacija."
  ],
  "За това досие няма запазени неразрешени редове.": [
    "No unresolved source rows are saved for this record.",
    "Δεν υπάρχουν αποθηκευμένες ανεπίλυτες γραμμές για τον φάκελο.",
    "Za ovaj dosije nema sačuvanih nerešenih redova."
  ],
  "Заглавие": [
    "Title",
    "Τίτλος",
    "Naslov"
  ],
  "Задай или замени": [
    "Set or replace",
    "Ορισμός ή αντικατάσταση",
    "Postavi ili zameni"
  ],
  "Запазени неразрешени стойности от източника": [
    "Saved unresolved source values",
    "Αποθηκευμένες ανεπίλυτες τιμές πηγής",
    "Sačuvane nerešene izvorne vrednosti"
  ],
  "Запази спецификациите": [
    "Save specifications",
    "Αποθήκευση προδιαγραφών",
    "Sačuvaj specifikacije"
  ],
  "Запази чернова": [
    "Save draft",
    "Αποθήκευση προχείρου",
    "Sačuvaj nacrt"
  ],
  "Записана е празна стойност за серийния номер.": [
    "An empty serial number is saved.",
    "Έχει αποθηκευτεί κενός σειριακός αριθμός.",
    "Sačuvan je prazan serijski broj."
  ],
  "Записани стойности": [
    "Saved values",
    "Αποθηκευμένες τιμές",
    "Sačuvane vrednosti"
  ],
  "Защитените търговски стойности не могат да се редактират от редактор.": [
    "Protected commercial values cannot be edited by an editor.",
    "Οι προστατευμένες εμπορικές τιμές δεν αλλάζουν από συντάκτη.",
    "Zaštićene komercijalne vrednosti urednik ne može menjati."
  ],
  "Изберете категория": [
    "Select category",
    "Επιλέξτε κατηγορία",
    "Izaberite kategoriju"
  ],
  "Изходните доказателства временно не са достъпни. Проверете разрешенията и локалната миграция M11.": [
    "Source evidence temporarily unavailable. Check permissions and local M11 migration.",
    "Τα στοιχεία πηγής δεν είναι προσωρινά διαθέσιμα. Ελέγξτε δικαιώματα και τοπική μετάβαση M11.",
    "Izvorni dokazi su privremeno nedostupni. Proverite prava i lokalnu M11 migraciju."
  ],
  "Инвентарен номер": [
    "Inventory number",
    "Αριθμός απογραφής",
    "Inventarski broj"
  ],
  "Инвентарен номер, категория, производител и модел се управляват от Owner или Administrator.": [
    "Inventory number, category, manufacturer and model are managed by Owner or Administrator.",
    "Ο αριθμός απογραφής, η κατηγορία, ο κατασκευαστής και το μοντέλο ορίζονται από Owner ή Administrator.",
    "Inventarskim brojem, kategorijom, proizvođačem i modelom upravlja Owner ili Administrator."
  ],
  "История и произход": [
    "History and provenance",
    "Ιστορικό και προέλευση",
    "Istorija i poreklo"
  ],
  "Категориите или производителите не са достъпни за създаване на досие.": [
    "Categories or manufacturers are unavailable for creating a record.",
    "Οι κατηγορίες ή οι κατασκευαστές δεν είναι διαθέσιμοι για δημιουργία φακέλου.",
    "Kategorije ili proizvođači nisu dostupni za kreiranje dosijea."
  ],
  "Код": [
    "Code",
    "Κωδικός",
    "Kod"
  ],
  "Към каталога": [
    "To catalog",
    "Προς κατάλογο",
    "Ka katalogu"
  ],
  "Към началото": [
    "Back to top",
    "Στην αρχή",
    "Na vrh"
  ],
  "МАШИННО ДОСИЕ": [
    "MACHINE RECORD",
    "ΦΑΚΕΛΟΣ ΜΗΧΑΝΗΜΑΤΟΣ",
    "DOSИJE MAŠINE"
  ],
  "Назад към каталога": [
    "Back to catalog",
    "Επιστροφή στον κατάλογο",
    "Nazad na katalog"
  ],
  "Начин на ценообразуване": [
    "Pricing method",
    "Τρόπος τιμολόγησης",
    "Način određivanja cene"
  ],
  "Не": [
    "No",
    "Όχι",
    "Ne"
  ],
  "Не е включен": [
    "Not included",
    "Δεν περιλαμβάνεται",
    "Nije uključeno"
  ],
  "Неактивните дефиниции се пазят заедно със стойностите и не могат да се редактират.": [
    "Inactive definitions are retained with their values and cannot be edited.",
    "Οι ανενεργοί ορισμοί διατηρούνται με τις τιμές και δεν τροποποιούνται.",
    "Neaktivne definicije se čuvaju sa vrednostima i ne mogu se menjati."
  ],
  "Неизвестно": [
    "Unknown",
    "Άγνωστο",
    "Nepoznato"
  ],
  "Непосочен": [
    "Not specified",
    "Δεν ορίστηκε",
    "Nije navedeno"
  ],
  "Няма активни дефиниции за въвеждане.": [
    "No active definitions for entry.",
    "Δεν υπάρχουν ενεργοί ορισμοί για εισαγωγή.",
    "Nema aktivnih definicija za unos."
  ],
  "Няма въведена стойност": [
    "No value entered",
    "Δεν έχει εισαχθεί τιμή",
    "Nema unete vrednosti"
  ],
  "Няма заглавие": [
    "No title",
    "Χωρίς τίτλο",
    "Bez naslova"
  ],
  "Няма записан сериен номер.": [
    "No serial number saved.",
    "Δεν έχει αποθηκευτεί σειριακός αριθμός.",
    "Serijski broj nije sačuvan."
  ],
  "Няма налична снимка за административен преглед": [
    "No image available for admin preview",
    "Δεν υπάρχει εικόνα για προεπισκόπηση διαχείρισης",
    "Nema slike za administrativni pregled"
  ],
  "Няма описание": [
    "No description",
    "Χωρίς περιγραφή",
    "Bez opisa"
  ],
  "Обнови цената и наличността": [
    "Update price and availability",
    "Ενημέρωση τιμής και διαθεσιμότητας",
    "Ažuriraj cenu i dostupnost"
  ],
  "Оригинална стойност от източника": [
    "Original source value",
    "Αρχική τιμή πηγής",
    "Originalna izvorna vrednost"
  ],
  "Оригиналните редове са запазени без автоматично преобразуване или измисляне на стойности.": [
    "Original rows are retained without automatic conversion or invented values.",
    "Οι αρχικές γραμμές διατηρούνται χωρίς αυτόματη μετατροπή ή επινόηση τιμών.",
    "Originalni redovi su sačuvani bez automatskog pretvaranja ili izmišljanja vrednosti."
  ],
  "Основните данни за редакция не са достъпни; досието не може да бъде записано безопасно.": [
    "Editing data is unavailable; the record cannot be saved safely.",
    "Τα στοιχεία επεξεργασίας δεν είναι διαθέσιμα· ο φάκελος δεν μπορεί να αποθηκευτεί με ασφάλεια.",
    "Podaci za izmenu nisu dostupni; dosije se ne može bezbedno sačuvati."
  ],
  "Отвори галерията": [
    "Open gallery",
    "Άνοιγμα συλλογής",
    "Otvori galeriju"
  ],
  "Отвори одитната история": [
    "Open audit history",
    "Άνοιγμα ιστορικού ελέγχου",
    "Otvori revizijsku istoriju"
  ],
  "По запитване": [
    "On request",
    "Κατόπιν αιτήματος",
    "Na upit"
  ],
  "Поверителен сериен номер": [
    "Confidential serial number",
    "Εμπιστευτικός σειριακός αριθμός",
    "Poverljiv serijski broj"
  ],
  "Поверителните данни не са достъпни; записването на досието ще запази текущия сериен номер.": [
    "Confidential data unavailable. Saving retains the current serial number.",
    "Τα εμπιστευτικά δεδομένα δεν είναι διαθέσιμα. Η αποθήκευση διατηρεί τον τρέχοντα σειριακό αριθμό.",
    "Poverljivi podaci nisu dostupni. Čuvanje zadržava trenutni serijski broj."
  ],
  "Подробният одитен журнал е достъпен в системната администрация.": [
    "Detailed audit log is available in system administration.",
    "Το αναλυτικό αρχείο ελέγχου είναι διαθέσιμο στη διαχείριση συστήματος.",
    "Detaljan revizijski dnevnik je u administraciji sistema."
  ],
  "Празните полета запазват текущите стойности. Неизвестните стойности остават празни; задължителните полета ще участват в бъдещата проверка за пълнота.": [
    "Blank fields retain current values. Unknown values stay blank; required fields are included in completeness checks.",
    "Τα κενά πεδία διατηρούν τις τρέχουσες τιμές. Οι άγνωστες τιμές μένουν κενές· τα υποχρεωτικά πεδία ελέγχονται για πληρότητα.",
    "Prazna polja čuvaju trenutne vrednosti. Nepoznate ostaju prazne; obavezna polja ulaze u proveru potpunosti."
  ],
  "Преводите не са достъпни.": [
    "Translations unavailable.",
    "Οι μεταφράσεις δεν είναι διαθέσιμες.",
    "Prevodi nisu dostupni."
  ],
  "Премахването на отметката не изтрива съществуваща оферта.": [
    "Unchecking does not delete an existing offer.",
    "Η αποεπιλογή δεν διαγράφει υπάρχουσα προσφορά.",
    "Uklanjanje oznake ne briše postojeću ponudu."
  ],
  "Промените се записват като чернова.": [
    "Changes are saved as a draft.",
    "Οι αλλαγές αποθηκεύονται ως πρόχειρο.",
    "Izmene se čuvaju kao nacrt."
  ],
  "Промяната се записва само когато е избрано „Обнови цената и наличността“. Публикувани оферти изискват прегледана редакция.": [
    "Changes are saved only when Update price and availability is selected. Published offers require a reviewed revision.",
    "Οι αλλαγές αποθηκεύονται μόνο με ενημέρωση τιμής και διαθεσιμότητας. Οι δημοσιευμένες προσφορές απαιτούν ελεγμένη αναθεώρηση.",
    "Izmene se čuvaju samo kada je izabrano ažuriranje cene i dostupnosti. Objavljene ponude zahtevaju pregledanu izmenu."
  ],
  "Пълнотата на задължителните спецификации временно не е достъпна.": [
    "Required specification completeness is temporarily unavailable.",
    "Η πληρότητα υποχρεωτικών προδιαγραφών δεν είναι προσωρινά διαθέσιμη.",
    "Potpunost obaveznih specifikacija je privremeno nedostupna."
  ],
  "Свързаните данни не са достъпни.": [
    "Related data unavailable.",
    "Τα σχετικά δεδομένα δεν είναι διαθέσιμα.",
    "Povezani podaci nisu dostupni."
  ],
  "Сериен номер": [
    "Serial number",
    "Σειριακός αριθμός",
    "Serijski broj"
  ],
  "Серийният номер е зареден поверително.": [
    "Serial number loaded confidentially.",
    "Ο σειριακός αριθμός φορτώθηκε εμπιστευτικά.",
    "Serijski broj je poverljivo učitan."
  ],
  "Спецификациите са само за преглед. Публикуваното съдържание се редактира чрез одобрена редакция.": [
    "Specifications are read-only. Published content requires an approved revision.",
    "Οι προδιαγραφές είναι μόνο για ανάγνωση. Το δημοσιευμένο περιεχόμενο απαιτεί εγκεκριμένη αναθεώρηση.",
    "Specifikacije su samo za pregled. Objavljeni sadržaj zahteva odobrenu izmenu."
  ],
  "Стойност": [
    "Value",
    "Τιμή",
    "Vrednost"
  ],
  "Създай оферта": [
    "Create offer",
    "Δημιουργία προσφοράς",
    "Kreiraj ponudu"
  ],
  "Създайте досие като чернова. Публикацията остава отделна прегледана стъпка.": [
    "Create a draft record. Publication is a separate reviewed step.",
    "Δημιουργήστε πρόχειρο φάκελο. Η δημοσίευση είναι ξεχωριστό ελεγμένο βήμα.",
    "Kreirajte nacrt dosijea. Objavljivanje je zaseban korak sa pregledom."
  ],
  "Състояние и защита": [
    "Condition and security",
    "Κατάσταση και ασφάλεια",
    "Stanje i zaštita"
  ],
  "Технически спецификации": [
    "Technical specifications",
    "Τεχνικές προδιαγραφές",
    "Tehničke specifikacije"
  ],
  "Технически характеристики": [
    "Technical features",
    "Τεχνικά χαρακτηριστικά",
    "Tehničke karakteristike"
  ],
  "Техническите спецификации са записани. Публичният каталог не е променен.": [
    "Specifications saved. The public catalog is unchanged.",
    "Οι προδιαγραφές αποθηκεύτηκαν. Ο δημόσιος κατάλογος δεν άλλαξε.",
    "Specifikacije su sačuvane. Javni katalog je nepromenjen."
  ],
  "Техническо състояние": [
    "Technical condition",
    "Τεχνική κατάσταση",
    "Tehničko stanje"
  ],
  "Физическа идентичност:": [
    "Physical identity:",
    "Φυσική ταυτότητα:",
    "Fizički identitet:"
  ],
  "Физически актив": [
    "Physical asset",
    "Φυσικό περιουσιακό στοιχείο",
    "Fizička imovina"
  ],
  "Фиксирана цена": [
    "Fixed price",
    "Σταθερή τιμή",
    "Fiksna cena"
  ],
  "Цена": [
    "Price",
    "Τιμή",
    "Cena"
  ],
  "Цена и наличност": [
    "Price and availability",
    "Τιμή και διαθεσιμότητα",
    "Cena i dostupnost"
  ],
  "Цена от": [
    "Price from",
    "Τιμή από",
    "Cena od"
  ],
  "Черновата е записана. Публичният каталог не е променен.": [
    "Draft saved. The public catalog is unchanged.",
    "Το πρόχειρο αποθηκεύτηκε. Ο δημόσιος κατάλογος δεν άλλαξε.",
    "Nacrt je sačuvan. Javni katalog je nepromenjen."
  ],
  "Черновата остава непубликувана до отделен преглед.": [
    "The draft remains unpublished until separate review.",
    "Το πρόχειρο παραμένει αδημοσίευτο μέχρι ξεχωριστό έλεγχο.",
    "Nacrt ostaje neobjavljen do zasebnog pregleda."
  ],
  "Размери и маса": [
    "Dimensions and mass",
    "Διαστάσεις και μάζα",
    "Dimenzije i masa"
  ],
  "Работни параметри": [
    "Operating parameters",
    "Παράμετροι λειτουργίας",
    "Radni parametri"
  ],
  "Задвижване и конфигурация": [
    "Drive and configuration",
    "Κίνηση και διαμόρφωση",
    "Pogon i konfiguracija"
  ],
  "Допълнителни характеристики": [
    "Additional features",
    "Πρόσθετα χαρακτηριστικά",
    "Dodatne karakteristike"
  ],
  "Общ преглед": [
    "Overview",
    "Επισκόπηση",
    "Pregled"
  ],
  "Архивирана": [
    "Archived",
    "Αρχειοθετημένη",
    "Arhivirana"
  ],
  "Не е попълнен": [
    "Not entered",
    "Δεν συμπληρώθηκε",
    "Nije uneto"
  ],
  "Досието е променено от друг потребител. Обновете страницата и прегледайте актуалните данни.": [
    "Another user changed the record. Refresh and review the current data.",
    "Άλλος χρήστης άλλαξε τον φάκελο. Ανανεώστε και ελέγξτε τα στοιχεία.",
    "Drugi korisnik je izmenio dosije. Osvežite stranicu i proverite podatke."
  ],
  "Публикувано съдържание се редактира чрез одобрена редакция във Phase 08.7.": [
    "Published content requires an approved revision in Phase 08.7.",
    "Το δημοσιευμένο περιεχόμενο απαιτεί εγκεκριμένη αναθεώρηση στη Phase 08.7.",
    "Objavljeni sadržaj zahteva odobrenu izmenu u Phase 08.7."
  ],
  "Категорията не може да се смени, докато досието има спецификации. Запазените стойности останаха непроменени.": [
    "Category cannot change while specifications exist. Saved values are unchanged.",
    "Η κατηγορία δεν αλλάζει όσο υπάρχουν προδιαγραφές. Οι τιμές παραμένουν ίδιες.",
    "Kategorija se ne može promeniti dok postoje specifikacije. Sačuvane vrednosti su nepromenjene."
  ],
  "Въведете едновременно числова стойност и мерна единица за всяка размерност или оставете и двете празни.": [
    "Enter both a number and unit for each dimension, or leave both blank.",
    "Εισαγάγετε αριθμό και μονάδα για κάθε διάσταση ή αφήστε και τα δύο κενά.",
    "Unesite broj i jedinicu za svaku dimenziju ili ostavite oba prazna."
  ],
  "Някоя стойност, мерна единица или диапазон не отговаря на дефиницията.": [
    "A value, unit or range does not match the definition.",
    "Μια τιμή, μονάδα ή περιοχή δεν συμφωνεί με τον ορισμό.",
    "Vrednost, jedinica ili opseg ne odgovara definiciji."
  ],
  "Медийният файл не беше свързан. Проверете достъпа и статуса му.": [
    "Media was not linked. Check access and status.",
    "Το αρχείο δεν συνδέθηκε. Ελέγξτε πρόσβαση και κατάσταση.",
    "Medij nije povezan. Proverite pristup i status."
  ],
  "Записът не е изчаквал 15 минути или вече е приключен; статусът му не е променен.": [
    "The record has not waited 15 minutes or is already complete. Its status is unchanged.",
    "Η εγγραφή δεν περίμενε 15 λεπτά ή έχει ολοκληρωθεί. Η κατάσταση δεν άλλαξε.",
    "Zapis nije čekao 15 minuta ili je već završen. Status je nepromenjen."
  ],
  "Промяната не беше записана. Проверете полетата и разрешенията.": [
    "Change not saved. Check fields and permissions.",
    "Η αλλαγή δεν αποθηκεύτηκε. Ελέγξτε πεδία και δικαιώματα.",
    "Izmena nije sačuvana. Proverite polja i prava."
  ],
  "Без заглавие": ["Untitled","Χωρίς τίτλο","Bez naslova"],
  "Производителят не е посочен": ["Manufacturer not specified","Δεν έχει οριστεί κατασκευαστής","Proizvođač nije naveden"],
  "Моделът не е посочен": ["Model not specified","Δεν έχει οριστεί μοντέλο","Model nije naveden"],
  "Отвори досието за": ["Open record for","Άνοιγμα καρτέλας για","Otvori dosije za"],
  "Редакция на публикувани текстове": ["Edit published text","Επεξεργασία δημοσιευμένων κειμένων","Uredi objavljene tekstove"],
  "Назад към досието": ["Back to record","Πίσω στην καρτέλα","Nazad na dosije"],
  "Черновата остава в администрацията до публикуване от собственик.": ["The draft stays in administration until the owner publishes it.","Το πρόχειρο παραμένει στη διαχείριση μέχρι να το δημοσιεύσει ο ιδιοκτήτης.","Nacrt ostaje u administraciji dok ga vlasnik ne objavi."],
  "Редакцията не е достъпна. Проверете миграцията и правата.": ["Revision unavailable. Check the migration and permissions.","Η επεξεργασία δεν είναι διαθέσιμη. Ελέγξτε τη μετανάστευση και τα δικαιώματα.","Uređivanje nije dostupno. Proverite migraciju i prava."],
  "Промяната не беше записана. Обновете страницата и проверете данните.": ["Change not saved. Reload and check the data.","Η αλλαγή δεν αποθηκεύτηκε. Ανανεώστε και ελέγξτε τα δεδομένα.","Izmena nije sačuvana. Osvežite stranicu i proverite podatke."],
  "Действието е изпълнено.": ["Action completed.","Η ενέργεια ολοκληρώθηκε.","Radnja je završena."],
  "Публикуваното досие е променено. Откажете черновата и започнете отново.": ["The published record changed. Discard the draft and start again.","Η δημοσιευμένη καρτέλα άλλαξε. Απορρίψτε το πρόχειρο και ξεκινήστε ξανά.","Objavljeni dosije je izmenjen. Odbacite nacrt i počnite ponovo."],
  "Публикувай запазената чернова": ["Publish saved draft","Δημοσίευση αποθηκευμένου προχείρου","Objavi sačuvani nacrt"],
  "Откажи черновата": ["Discard draft","Απόρριψη προχείρου","Odbaci nacrt"],
  "Отказана": ["Discarded","Απορρίφθηκε","Odbačena"],

};

export function translateAdmin(locale: Locale, text: string): string {
  if (locale === "bg") return text;
  const entry = Object.hasOwn(messages, text) ? messages[text] : undefined;
  return entry?.[locale === "en" ? 0 : locale === "el" ? 1 : 2] ?? text;
}

export function countryDisplayName(locale: Locale, code: string, fallback: string): string {
  if (locale === "bg") return fallback;
  try { return new Intl.DisplayNames([locale], {type:"region", fallback:"none"}).of(code) ?? fallback; }
  catch { return fallback; }
}
