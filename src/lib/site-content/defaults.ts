import type {PageContent,PageSlug,PageLocale,PageText} from "./model";

function page(title:string,lead:string,sections:[string,string][]):PageText {
 return {title,lead,sections:sections.map(([heading,body])=>({heading,body}))};
}
export const defaultPages:Record<PageSlug,PageContent>={
 about:{
  "bg": {
    "title": "За нас",
    "lead": "Щайгер БГ ЕООД е българска компания, регистрирана през 2007 година. Специализирани сме в отдаването под наем и продажбата на подемна, строителна и специализирана техника. Предлагаме комплексно обслужване, което включва избор на оборудване, сервизна поддръжка и специализиран транспорт.",
    "sections": [
      {
        "heading": "Нашата философия",
        "body": "Клиентът е в центъра на нашата работа. Вярваме, че всяко успешно партньорство започва с разбиране на конкретните потребности, открита комуникация и професионално отношение.\n\nНезависимо от мащаба на обекта или сложността на задачата, подхождаме с внимание и отговорност. Съдействаме при избора на подходяща техника, уточняването на условията и организацията на необходимите услуги.\n\nКогато възникнат въпроси, технически затруднения или промени в обстоятелствата, нашият екип е насреща, за да потърси практично решение заедно с клиента."
      },
      {
        "heading": "Техника под наем и за продажба",
        "body": "Предлагаме автовишки, ножични платформи, самоходни вишки, челни и телескопични товарачи, както и друга едра строителна механизация.\n\nПомагаме при избора на оборудване според работната височина, условията на терена, характера на дейността и продължителността на работата."
      },
      {
        "heading": "Собствен сервиз и квалифициран екип",
        "body": "Щайгер БГ развива собствена лицензирана сервизна база с опитни и квалифицирани специалисти, които се грижат за техническото състояние на машините.\n\nИзвършваме ремонти, технически прегледи и мобилно сервизно обслужване на място. Разполагаме и с обучени оператори на автовишки, притежаващи необходимите удостоверения за правоспособност."
      },
      {
        "heading": "Специализиран транспорт",
        "body": "Разполагаме със собствен специализиран транспорт за превоз на тежки и извънгабаритни товари, строителна механизация и подемна техника.\n\nПредлагаме също автовози и пътна помощ. При необходимост съгласуваме с клиента условията за доставка и извозване на оборудването."
      },
      {
        "heading": "Техническа документация и безопасност",
        "body": "Придаваме особено значение на техническата изправност, документацията и безопасната експлоатация.\n\nСпоред фирмената информация машините и съоръженията разполагат с пълна техническа документация и отговарят на приложимите изисквания за технически надзор."
      },
      {
        "heading": "Работа в България, Гърция и Сърбия",
        "body": "Развиваме дейност в България, Гърция и Сърбия. За конкретни обекти обсъждаме необходимата техника, условията за обслужване и организацията на транспорта."
      },
      {
        "heading": "Нашият ангажимент",
        "body": "За нас доброто обслужване продължава през целия период на работа с клиента.\n\nСтремим се към дългосрочни професионални отношения, изградени върху доверие, отговорност и последователна подкрепа.\n\nSTAIGER BG — Височина. Сила. Решения."
      }
    ]
  },
  "en": {
    "title": "About us",
    "lead": "Staiger BG EOOD is a Bulgarian company registered in 2007. We specialise in the hire and sale of lifting, construction and specialist equipment. Our comprehensive service includes equipment selection, maintenance support and specialist transport.",
    "sections": [
      {
        "heading": "Our philosophy",
        "body": "Our clients are at the heart of our work. We believe successful partnerships begin with understanding specific needs, open communication and a professional approach.\n\nWhatever the scale of the site or complexity of the task, we approach it with care and responsibility. We help select suitable equipment, clarify terms and arrange the necessary services.\n\nWhen questions, technical difficulties or changing circumstances arise, our team works with the client to find a practical solution."
      },
      {
        "heading": "Equipment for hire and sale",
        "body": "We offer truck-mounted platforms, scissor lifts, self-propelled lifts, wheel loaders, telehandlers and other heavy construction machinery.\n\nWe help select equipment according to working height, ground conditions, the nature of the work and its duration."
      },
      {
        "heading": "Our service facility and qualified team",
        "body": "Staiger BG operates its own licensed service facility with experienced, qualified specialists who care for the technical condition of the machines.\n\nWe provide repairs, technical inspections and mobile servicing on site. Our trained truck-mounted platform operators hold the required competency certificates."
      },
      {
        "heading": "Specialist transport",
        "body": "We operate our own specialist transport for heavy and oversized loads, construction machinery and lifting equipment.\n\nWe also offer vehicle transporters and roadside assistance. Where needed, we agree delivery and collection arrangements with the client."
      },
      {
        "heading": "Technical documentation and safety",
        "body": "We attach particular importance to technical condition, documentation and safe operation.\n\nAccording to company information, the machines and equipment have complete technical documentation and meet applicable technical supervision requirements."
      },
      {
        "heading": "Work in Bulgaria, Greece and Serbia",
        "body": "We operate in Bulgaria, Greece and Serbia. For individual sites, we discuss the equipment required, service arrangements and transport planning."
      },
      {
        "heading": "Our commitment",
        "body": "For us, good service continues throughout the entire period of working with the client.\n\nWe strive for long-term professional relationships built on trust, responsibility and consistent support.\n\nSTAIGER BG — Height. Strength. Solutions."
      }
    ]
  },
  "el": {
    "title": "Σχετικά με εμάς",
    "lead": "Η Staiger BG EOOD είναι βουλγαρική εταιρεία που καταχωρίστηκε το 2007. Ειδικευόμαστε στην ενοικίαση και πώληση ανυψωτικού, κατασκευαστικού και ειδικού εξοπλισμού. Παρέχουμε επιλογή εξοπλισμού, τεχνική υποστήριξη και εξειδικευμένες μεταφορές.",
    "sections": [
      {
        "heading": "Η φιλοσοφία μας",
        "body": "Οι πελάτες βρίσκονται στο επίκεντρο της εργασίας μας. Πιστεύουμε ότι κάθε επιτυχημένη συνεργασία αρχίζει με την κατανόηση των αναγκών, την ανοιχτή επικοινωνία και τον επαγγελματισμό.\n\nΑνεξάρτητα από το μέγεθος του έργου ή τη δυσκολία της εργασίας, προσεγγίζουμε κάθε ανάγκη με υπευθυνότητα. Βοηθάμε στην επιλογή εξοπλισμού, στη διευκρίνιση των όρων και στην οργάνωση των υπηρεσιών.\n\nΌταν προκύπτουν ερωτήματα, τεχνικές δυσκολίες ή αλλαγές, αναζητούμε μαζί με τον πελάτη μια πρακτική λύση."
      },
      {
        "heading": "Εξοπλισμός προς ενοικίαση και πώληση",
        "body": "Προσφέρουμε καλαθοφόρα, ψαλιδωτές και αυτοκινούμενες πλατφόρμες, μετωπικούς και τηλεσκοπικούς φορτωτές και άλλα βαρέα μηχανήματα.\n\nΒοηθάμε στην επιλογή με βάση το ύψος εργασίας, το έδαφος, το είδος και τη διάρκεια των εργασιών."
      },
      {
        "heading": "Δικό μας συνεργείο και εξειδικευμένη ομάδα",
        "body": "Η Staiger BG διαθέτει δική της αδειοδοτημένη βάση σέρβις με έμπειρους και εξειδικευμένους τεχνικούς.\n\nΠαρέχουμε επισκευές, τεχνικούς ελέγχους και κινητό σέρβις στον χώρο σας. Οι εκπαιδευμένοι χειριστές καλαθοφόρων διαθέτουν τις απαιτούμενες πιστοποιήσεις."
      },
      {
        "heading": "Εξειδικευμένες μεταφορές",
        "body": "Διαθέτουμε δικά μας ειδικά μεταφορικά μέσα για βαριά και υπερμεγέθη φορτία, μηχανήματα και ανυψωτικό εξοπλισμό.\n\nΠροσφέρουμε επίσης μεταφορά αυτοκινήτων και οδική βοήθεια. Συμφωνούμε με τον πελάτη τους όρους παράδοσης και παραλαβής."
      },
      {
        "heading": "Τεχνική τεκμηρίωση και ασφάλεια",
        "body": "Δίνουμε ιδιαίτερη σημασία στην τεχνική κατάσταση, την τεκμηρίωση και την ασφαλή λειτουργία.\n\nΣύμφωνα με τα στοιχεία της εταιρείας, ο εξοπλισμός διαθέτει πλήρη τεχνική τεκμηρίωση και πληροί τις εφαρμοστέες απαιτήσεις τεχνικής εποπτείας."
      },
      {
        "heading": "Δραστηριότητα στη Βουλγαρία, Ελλάδα και Σερβία",
        "body": "Δραστηριοποιούμαστε στη Βουλγαρία, την Ελλάδα και τη Σερβία. Για κάθε έργο συζητάμε τον εξοπλισμό, την εξυπηρέτηση και την οργάνωση της μεταφοράς."
      },
      {
        "heading": "Η δέσμευσή μας",
        "body": "Η καλή εξυπηρέτηση συνεχίζεται σε όλη τη διάρκεια της συνεργασίας.\n\nΕπιδιώκουμε μακροχρόνιες επαγγελματικές σχέσεις με εμπιστοσύνη, υπευθυνότητα και συνεχή υποστήριξη.\n\nSTAIGER BG — Ύψος. Δύναμη. Λύσεις."
      }
    ]
  },
  "sr": {
    "title": "O nama",
    "lead": "Staiger BG EOOD je bugarska kompanija registrovana 2007. godine. Specijalizovani smo za najam i prodaju podizne, građevinske i specijalizovane opreme. Naša usluga obuhvata izbor opreme, servisnu podršku i specijalizovani transport.",
    "sections": [
      {
        "heading": "Naša filozofija",
        "body": "Klijent je u središtu našeg rada. Verujemo da uspešno partnerstvo počinje razumevanjem potreba, otvorenom komunikacijom i profesionalnim odnosom.\n\nBez obzira na obim objekta ili složenost zadatka, pristupamo sa pažnjom i odgovornošću. Pomažemo pri izboru opreme, razjašnjavanju uslova i organizaciji usluga.\n\nKada se pojave pitanja, tehničke poteškoće ili promene okolnosti, zajedno sa klijentom tražimo praktično rešenje."
      },
      {
        "heading": "Oprema za najam i prodaju",
        "body": "Nudimo kamionske, makazaste i samohodne platforme, čeone i teleskopske utovarivače i druge teške građevinske mašine.\n\nPomažemo u izboru prema radnoj visini, uslovima terena, vrsti i trajanju rada."
      },
      {
        "heading": "Sopstveni servis i stručni tim",
        "body": "Staiger BG ima sopstvenu licenciranu servisnu bazu sa iskusnim i kvalifikovanim stručnjacima.\n\nObavljamo popravke, tehničke preglede i mobilni servis na lokaciji. Obučeni operateri kamionskih platformi imaju potrebne potvrde o osposobljenosti."
      },
      {
        "heading": "Specijalizovani transport",
        "body": "Imamo sopstveni specijalizovani transport za teške i vangabaritne terete, građevinske mašine i podiznu opremu.\n\nNudimo i prevoz vozila i pomoć na putu. Po potrebi dogovaramo isporuku i odvoz sa klijentom."
      },
      {
        "heading": "Tehnička dokumentacija i bezbednost",
        "body": "Posebnu pažnju posvećujemo tehničkoj ispravnosti, dokumentaciji i bezbednom radu.\n\nPrema podacima kompanije, oprema ima potpunu tehničku dokumentaciju i ispunjava primenljive zahteve tehničkog nadzora."
      },
      {
        "heading": "Poslovanje u Bugarskoj, Grčkoj i Srbiji",
        "body": "Poslujemo u Bugarskoj, Grčkoj i Srbiji. Za svaki objekat razmatramo potrebnu opremu, uslove usluge i organizaciju transporta."
      },
      {
        "heading": "Naša posvećenost",
        "body": "Dobra usluga traje tokom celog perioda saradnje sa klijentom.\n\nTežimo dugoročnim profesionalnim odnosima zasnovanim na poverenju, odgovornosti i doslednoj podršci.\n\nSTAIGER BG — Visina. Snaga. Rešenja."
      }
    ]
  }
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
