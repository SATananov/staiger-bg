import type {PageLocale} from "./model";
const labels={
 bg:["Страници на сайта","Редактирайте текста и публикувайте одобрените промени.","Редактирай","Заглавие","Въвеждащ текст","Раздел","Текст","Запази чернова","Публикувай","Запазете черновата преди публикуване.","Назад към страниците","Публикувана","Няма публикация","Черновата е запазена.","Страницата е публикувана.","Записът е променен. Прегледайте актуалната версия.","Проверете задължителните полета.","Съдържанието не е достъпно. Проверете миграцията или опитайте отново."],
 en:["Website pages","Edit text and publish approved changes.","Edit","Title","Introduction","Section","Text","Save draft","Publish","Save the draft before publishing.","Back to pages","Published","Not published","Draft saved.","Page published.","The page changed. Review the current version.","Check the required fields.","Content unavailable. Check the migration or try again."],
 el:["Σελίδες ιστοτόπου","Επεξεργαστείτε το κείμενο και δημοσιεύστε τις εγκεκριμένες αλλαγές.","Επεξεργασία","Τίτλος","Εισαγωγή","Ενότητα","Κείμενο","Αποθήκευση προσχεδίου","Δημοσίευση","Αποθηκεύστε το προσχέδιο πριν τη δημοσίευση.","Πίσω στις σελίδες","Δημοσιευμένη","Δεν έχει δημοσιευτεί","Το προσχέδιο αποθηκεύτηκε.","Η σελίδα δημοσιεύτηκε.","Η σελίδα άλλαξε. Ελέγξτε την τρέχουσα έκδοση.","Ελέγξτε τα υποχρεωτικά πεδία.","Το περιεχόμενο δεν είναι διαθέσιμο."],
 sr:["Stranice sajta","Uredite tekst i objavite odobrene izmene.","Uredi","Naslov","Uvod","Odeljak","Tekst","Sačuvaj nacrt","Objavi","Sačuvajte nacrt pre objavljivanja.","Nazad na stranice","Objavljeno","Nije objavljeno","Nacrt je sačuvan.","Stranica je objavljena.","Stranica je promenjena. Proverite trenutnu verziju.","Proverite obavezna polja.","Sadržaj nije dostupan."]
} satisfies Record<PageLocale,string[]>;
export function pageLabels(locale:PageLocale) {
 const [pages,description,edit,title,lead,section,body,save,publish,saveFirst,back,published,unpublished,saved,done,conflict,invalid,error]=labels[locale];
 return {pages,description,edit,title,lead,section,body,save,publish,saveFirst,back,published,unpublished,saved,done,conflict,invalid,error};
}
