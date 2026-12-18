import type {PageContent,PageSlug,PageLocale,PageText} from "./model";

function page(title:string,lead:string,sections:[string,string][]):PageText {
 return {title,lead,sections:sections.map(([heading,body])=>({heading,body}))};
}
export const defaultPages:Record<PageSlug,PageContent>={
 about:{
  bg:page("За нас","Щайгер БГ ЕООД е българска компания, регистрирана през 2007 г. Предлагаме подемна, строителна и специализирана техника под наем и за продажба, със сервизна и транспортна подкрепа.",[
   ["Техника под наем и за продажба","В каталога ще откриете автовишки, ножични и самоходни платформи, телескопични товарачи и друга строителна техника. Екипът ни съдейства при избора според нуждите на обекта."],
   ["Собствен сервиз","Сервизната ни база в Кърджали обслужва подемни съоръжения. Извършваме ремонти и прегледи, както и мобилно обслужване на място."],
   ["Специализиран транспорт","Разполагаме със собствен специализиран транспорт за тежки и извънгабаритни товари. Предлагаме също автовози и пътна помощ."]
  ]),
  en:page("About us","Founded in Bulgaria in 2007, Staiger BG EOOD provides lifting, construction and specialist equipment for hire and sale, supported by service and transport activities.",[
   ["Equipment hire and sales","Our catalogue covers truck-mounted platforms, scissor and self-propelled lifts, telehandlers and other construction equipment. Our team can help you choose equipment for your site."],
   ["Our service facility","Our service base in Kardzhali supports lifting equipment repairs and inspections. We also provide mobile servicing on site."],
   ["Specialist transport","Our own specialist transport supports the movement of heavy and oversized loads. We also offer vehicle transport and roadside assistance."]
  ]),
  el:page("Σχετικά με εμάς","Η Staiger BG EOOD ιδρύθηκε στη Βουλγαρία το 2007 και προσφέρει ανυψωτικό, κατασκευαστικό και ειδικό εξοπλισμό προς ενοικίαση και πώληση, με υποστήριξη σέρβις και μεταφορών.",[
   ["Ενοικίαση και πώληση εξοπλισμού","Ο κατάλογός μας περιλαμβάνει καλαθοφόρα, ψαλιδωτές και αυτοκινούμενες πλατφόρμες, τηλεσκοπικούς φορτωτές και άλλο κατασκευαστικό εξοπλισμό. Η ομάδα μας βοηθά στην επιλογή για το έργο σας."],
   ["Το συνεργείο μας","Η βάση μας στο Κάρτζαλι υποστηρίζει επισκευές και ελέγχους ανυψωτικού εξοπλισμού. Παρέχουμε επίσης κινητό σέρβις στον χώρο σας."],
   ["Εξειδικευμένες μεταφορές","Διαθέτουμε δικά μας ειδικά μεταφορικά μέσα για βαριά και υπερμεγέθη φορτία. Προσφέρουμε επίσης μεταφορά οχημάτων και οδική βοήθεια."]
  ]),
  sr:page("O nama","Staiger BG EOOD je bugarska kompanija osnovana 2007. godine. Iznajmljujemo i prodajemo podiznu, građevinsku i specijalizovanu opremu uz servisnu i transportnu podršku.",[
   ["Najam i prodaja opreme","Katalog obuhvata kamionske, makazaste i samohodne platforme, teleskopske utovarivače i drugu građevinsku opremu. Naš tim pomaže pri izboru opreme za objekat."],
   ["Naš servis","Servisna baza u Kardžaliju pruža popravke i preglede podizne opreme. Dostupan je i mobilni servis na lokaciji."],
   ["Specijalizovani transport","Imamo sopstveni specijalizovani transport za teške i vangabaritne terete. Nudimo i prevoz vozila i pomoć na putu."]
  ])
 },
 service:{
  bg:page("Сервиз","Поддръжка и ремонт на подемна техника в сервизната ни база в Кърджали и на място при клиента.",[["Ремонт", "Опишете неизправността и посочете модела на машината. Ще уточним необходимите действия и условията за ремонт."], ["Прегледи", "За сервизен преглед споделете вида на техниката и желаната дата. Екипът ни ще потвърди възможностите за обслужване."], ["Мобилен сервиз", "Когато техниката е на обект, можем да обсъдим посещение на място. Изпратете адрес и кратко описание на проблема."]]),
  en:page("Service","Maintenance and repair of lifting equipment at our Kardzhali service base and at customer sites.",[["Repairs", "Describe the fault and provide the machine model so we can discuss the work and repair conditions."], ["Service inspections", "Tell us the equipment type and preferred date. Our team will confirm the available service options."], ["Mobile service", "For equipment on site, send the address and a brief description of the issue so we can discuss a visit."]]),
  el:page("Σέρβις","Συντήρηση και επισκευή ανυψωτικού εξοπλισμού στη βάση μας στο Κάρτζαλι και στον χώρο του πελάτη.",[["Επισκευές", "Περιγράψτε τη βλάβη και αναφέρετε το μοντέλο για να συζητήσουμε τις εργασίες."], ["Έλεγχοι", "Στείλτε τον τύπο εξοπλισμού και την επιθυμητή ημερομηνία. Η ομάδα μας θα επιβεβαιώσει τις επιλογές."], ["Κινητό σέρβις", "Για εξοπλισμό στον χώρο του έργου, στείλτε τη διεύθυνση και μια σύντομη περιγραφή του προβλήματος."]]),
  sr:page("Servis","Održavanje i popravka podizne opreme u bazi u Kardžaliju i na lokaciji klijenta.",[["Popravke", "Opišite kvar i navedite model mašine kako bismo dogovorili radove."], ["Pregledi", "Pošaljite vrstu opreme i željeni datum. Naš tim će potvrditi mogućnosti pregleda."], ["Mobilni servis", "Za opremu na gradilištu pošaljite adresu i kratak opis problema radi dogovora o poseti."]]),
 },
 transport:{
  bg:page("Специализиран транспорт","Организираме превоз на тежка и извънгабаритна техника. За конкретна оферта са важни размерите, теглото и маршрутът.",[["Тежки товари", "Посочете вида, теглото и размерите на товара, както и местата за товарене и разтоварване."], ["Извънгабаритен транспорт", "При извънгабаритен товар уточняваме маршрута, габаритите и условията за достъп до обекта."], ["Автовози и пътна помощ", "За превоз на автомобил или пътна помощ изпратете местоположение, вид на превозното средство и желан час."]]),
  en:page("Specialist transport","We arrange transport for heavy and oversized equipment. Dimensions, weight and route help us prepare a specific quotation.",[["Heavy loads", "Provide the load type, weight and dimensions, together with pickup and delivery locations."], ["Oversized transport", "For oversized loads, we discuss the route, dimensions and site access requirements."], ["Vehicle transport and roadside assistance", "For vehicle transport or roadside assistance, send the location, vehicle type and preferred time."]]),
  el:page("Εξειδικευμένες μεταφορές","Οργανώνουμε μεταφορές βαρέος και υπερμεγέθους εξοπλισμού. Οι διαστάσεις, το βάρος και η διαδρομή βοηθούν στην προσφορά.",[["Βαριά φορτία", "Στείλτε τον τύπο, το βάρος και τις διαστάσεις του φορτίου, μαζί με τα σημεία παραλαβής και παράδοσης."], ["Υπερμεγέθεις μεταφορές", "Συζητάμε τη διαδρομή, τις διαστάσεις και την πρόσβαση στον χώρο."], ["Μεταφορά οχημάτων και οδική βοήθεια", "Στείλτε τοποθεσία, τύπο οχήματος και επιθυμητή ώρα."]]),
  sr:page("Specijalizovani transport","Organizujemo prevoz teške i vangabaritne opreme. Dimenzije, težina i ruta pomažu pri izradi ponude.",[["Teški tereti", "Navedite vrstu, težinu i dimenzije tereta, kao i mesta preuzimanja i isporuke."], ["Vangabaritni prevoz", "Dogovaramo rutu, dimenzije i uslove pristupa lokaciji."], ["Prevoz vozila i pomoć na putu", "Pošaljite lokaciju, vrstu vozila i željeno vreme."]]),
 },
 projects:{
  bg:page("Проекти","Разгледайте как подемната техника и транспортът могат да бъдат съгласувани с нуждите на вашия обект.",[["Подемна техника на обекта", "При избор на техника споделете работната височина, достъпа и условията на терена."], ["Доставка и извозване", "Когато е необходим транспорт, уточняваме мястото за доставка и извозване на техниката."], ["Запитване за проект", "Изпратете местоположение, срокове и описание на работата. Ще обсъдим необходимата техника и следващите стъпки."]]),
  en:page("Projects","Explore how lifting equipment and transport can be coordinated around your site requirements.",[["Equipment on site", "Share the working height, access and ground conditions when choosing equipment."], ["Delivery and collection", "Where transport is needed, we agree the delivery and collection locations."], ["Project enquiries", "Send the location, schedule and a description of the work so we can discuss equipment and next steps."]]),
  el:page("Έργα","Δείτε πώς ο ανυψωτικός εξοπλισμός και η μεταφορά μπορούν να συντονιστούν με τις ανάγκες του έργου σας.",[["Εξοπλισμός στον χώρο", "Στείλτε το ύψος εργασίας, την πρόσβαση και τις συνθήκες του εδάφους."], ["Παράδοση και παραλαβή", "Όταν χρειάζεται μεταφορά, συμφωνούμε τα σημεία παράδοσης και παραλαβής."], ["Αίτημα έργου", "Στείλτε τοποθεσία, χρονοδιάγραμμα και περιγραφή εργασιών για να συζητήσουμε τα επόμενα βήματα."]]),
  sr:page("Projekti","Pogledajte kako se podizna oprema i transport mogu uskladiti sa potrebama vašeg objekta.",[["Oprema na objektu", "Navedite radnu visinu, pristup i uslove terena pri izboru opreme."], ["Isporuka i preuzimanje", "Kada je potreban transport, dogovaramo mesta isporuke i preuzimanja."], ["Upit za projekat", "Pošaljite lokaciju, rokove i opis radova kako bismo razgovarali o opremi i narednim koracima."]]),
 }
};
export const pageNames:Record<PageLocale,Record<PageSlug,string>>={
 bg:{about:"За нас",service:"Сервиз",transport:"Транспорт",projects:"Проекти"},
 en:{about:"About us",service:"Service",transport:"Transport",projects:"Projects"},
 el:{about:"Σχετικά με εμάς",service:"Σέρβις",transport:"Μεταφορές",projects:"Έργα"},
 sr:{about:"O nama",service:"Servis",transport:"Transport",projects:"Projekti"}
};
