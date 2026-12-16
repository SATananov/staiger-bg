import type { Locale } from "../../config/locales";
import type { EquipmentCategory, MachineSpecification } from "../../types/equipment";
import { localizeCategory } from "../../data/categories.ts";

type OtherLocale = Exclude<Locale,"bg">;
type Translation = readonly [string,string,string];
const index: Record<OtherLocale,0|1|2> = {en:0,el:1,sr:2};
// Reviewed exact source strings; no rewriting of identities, quantities or stored source data.
const titleTranslations: Readonly<Record<string,Translation>> = {
  "NPE 5.7 Електро": [
    "NPE 5.7 — Electric",
    "NPE 5.7 — Ηλεκτρικό",
    "NPE 5.7 — Električni"
  ],
  "NPE 8.4 Електро": [
    "NPE 8.4 — Electric",
    "NPE 8.4 — Ηλεκτρικό",
    "NPE 8.4 — Električni"
  ],
  "NPE 10.3 Електро": [
    "NPE 10.3 — Electric",
    "NPE 10.3 — Ηλεκτρικό",
    "NPE 10.3 — Električni"
  ],
  "NPD19.2  Дизел": [
    "NPD19.2 — Diesel",
    "NPD19.2 — Πετρελαιοκίνητο",
    "NPD19.2 — Dizel"
  ],
  "NPD18.7  Дизел": [
    "NPD18.7 — Diesel",
    "NPD18.7 — Πετρελαιοκίνητο",
    "NPD18.7 — Dizel"
  ],
  "NPD15.5  Дизел": [
    "NPD15.5 — Diesel",
    "NPD15.5 — Πετρελαιοκίνητο",
    "NPD15.5 — Dizel"
  ],
  "NPD16  Дизел": [
    "NPD16 — Diesel",
    "NPD16 — Πετρελαιοκίνητο",
    "NPD16 — Dizel"
  ],
  "NPD13 Дизел": [
    "NPD13 — Diesel",
    "NPD13 — Πετρελαιοκίνητο",
    "NPD13 — Dizel"
  ],
  "NPD14.2  Дизел": [
    "NPD14.2 — Diesel",
    "NPD14.2 — Πετρελαιοκίνητο",
    "NPD14.2 — Dizel"
  ],
  "NPE 7.8 Електро": [
    "NPE 7.8 — Electric",
    "NPE 7.8 — Ηλεκτρικό",
    "NPE 7.8 — Električni"
  ],
  "NPE12.8 Електро": [
    "NPE12.8 — Electric",
    "NPE12.8 — Ηλεκτρικό",
    "NPE12.8 — Električni"
  ],
  "NPE17.1  Eлектро": [
    "NPE17.1 — Electric",
    "NPE17.1 — Ηλεκτρικό",
    "NPE17.1 — Električni"
  ],
  "GROVE AMZ 86 XT   4х4х4": [
    "GROVE AMZ 86 XT   4x4x4",
    "GROVE AMZ 86 XT   4x4x4",
    "GROVE AMZ 86 XT   4x4x4"
  ],
  "SDATV22.80- HYBRID": [
    "SDATV22.80 — Hybrid",
    "SDATV22.80 — Υβριδικό",
    "SDATV22.80 — Hibridni"
  ],
  "SDATV30- HYBRID": [
    "SDATV30 — Hybrid",
    "SDATV30 — Υβριδικό",
    "SDATV30 — Hibridni"
  ],
  "Teupen Leo 30 T-- HYBRID": [
    "Teupen Leo 30 T — Hybrid",
    "Teupen Leo 30 T — Υβριδικό",
    "Teupen Leo 30 T — Hibridni"
  ],
  "NPE13 Електро": [
    "NPE13 — Electric",
    "NPE13 — Ηλεκτρικό",
    "NPE13 — Električni"
  ],
  "NPD18  Дизел": [
    "NPD18 — Diesel",
    "NPD18 — Πετρελαιοκίνητο",
    "NPD18 — Dizel"
  ],
  "NPE 9.5 Електро": [
    "NPE 9.5 — Electric",
    "NPE 9.5 — Ηλεκτρικό",
    "NPE 9.5 — Električni"
  ],
  "NPE 12 Електро": [
    "NPE 12 — Electric",
    "NPE 12 — Ηλεκτρικό",
    "NPE 12 — Električni"
  ],
  "NPD22.5  Дизел": [
    "NPD22.5 — Diesel",
    "NPD22.5 — Πετρελαιοκίνητο",
    "NPD22.5 — Dizel"
  ],
  "NPD 12  Дизел": [
    "NPD 12 — Diesel",
    "NPD 12 — Πετρελαιοκίνητο",
    "NPD 12 — Dizel"
  ],
  "NPD21.5  Дизел": [
    "NPD21.5 — Diesel",
    "NPD21.5 — Πετρελαιοκίνητο",
    "NPD21.5 — Dizel"
  ],
  "NPD18.5  Дизел": [
    "NPD18.5 — Diesel",
    "NPD18.5 — Πετρελαιοκίνητο",
    "NPD18.5 — Dizel"
  ],
  "NPD 9.92 Дизел": [
    "NPD 9.92 — Diesel",
    "NPD 9.92 — Πετρελαιοκίνητο",
    "NPD 9.92 — Dizel"
  ],
  "NPD14.2 Дизел": [
    "NPD14.2 — Diesel",
    "NPD14.2 — Πετρελαιοκίνητο",
    "NPD14.2 — Dizel"
  ],
  "NPE14.5 Eлектро": [
    "NPE14.5 — Electric",
    "NPE14.5 — Ηλεκτρικό",
    "NPE14.5 — Električni"
  ],
  "NPE12.5 Електро": [
    "NPE12.5 — Electric",
    "NPE12.5 — Ηλεκτρικό",
    "NPE12.5 — Električni"
  ],
  "NPD12.8  Дизел": [
    "NPD12.8 — Diesel",
    "NPD12.8 — Πετρελαιοκίνητο",
    "NPD12.8 — Dizel"
  ],
  "JLG 330 CRT 4х4": [
    "JLG 330 CRT 4x4",
    "JLG 330 CRT 4x4",
    "JLG 330 CRT 4x4"
  ],
  "NPD 12.24 Дизел": [
    "NPD 12.24 — Diesel",
    "NPD 12.24 — Πετρελαιοκίνητο",
    "NPD 12.24 — Dizel"
  ],
  "NPE 3.7 Електро": [
    "NPE 3.7 — Electric",
    "NPE 3.7 — Ηλεκτρικό",
    "NPE 3.7 — Električni"
  ],
  "NPE 4.55 Електро": [
    "NPE 4.55 — Electric",
    "NPE 4.55 — Ηλεκτρικό",
    "NPE 4.55 — Električni"
  ],
  "NPD 10.2  Дизел": [
    "NPD 10.2 — Diesel",
    "NPD 10.2 — Πετρελαιοκίνητο",
    "NPD 10.2 — Dizel"
  ],
  "NPD 11.8  Дизел": [
    "NPD 11.8 — Diesel",
    "NPD 11.8 — Πετρελαιοκίνητο",
    "NPD 11.8 — Dizel"
  ],
  "NPE 9.8 Електро": [
    "NPE 9.8 — Electric",
    "NPE 9.8 — Ηλεκτρικό",
    "NPE 9.8 — Električni"
  ],
  "NPD17.3  Дизел": [
    "NPD17.3 — Diesel",
    "NPD17.3 — Πετρελαιοκίνητο",
    "NPD17.3 — Dizel"
  ],
  "NPD14.5 Дизел": [
    "NPD14.5 — Diesel",
    "NPD14.5 — Πετρελαιοκίνητο",
    "NPD14.5 — Dizel"
  ],
  "NPE 5.1 Електро": [
    "NPE 5.1 — Electric",
    "NPE 5.1 — Ηλεκτρικό",
    "NPE 5.1 — Električni"
  ],
  "джет Bombardier Sea Doo GTS PRO": [
    "Bombardier Sea Doo GTS PRO — personal watercraft",
    "Bombardier Sea Doo GTS PRO — υδροσκάφος",
    "Bombardier Sea Doo GTS PRO — skuter za vodu"
  ],
  "Мотокар KALMAR-DC6-600": [
    "KALMAR-DC6-600 forklift",
    "Περονοφόρο KALMAR-DC6-600",
    "Viljuškar KALMAR-DC6-600"
  ],
  "HAULOTTE COMPACT 10 DX 4х4": [
    "HAULOTTE COMPACT 10 DX 4x4",
    "HAULOTTE COMPACT 10 DX 4x4",
    "HAULOTTE COMPACT 10 DX 4x4"
  ],
  "NPD 15 Дизел": [
    "NPD 15 — Diesel",
    "NPD 15 — Πετρελαιοκίνητο",
    "NPD 15 — Dizel"
  ],
  "Ремарке за автомобил/ джип  BAIER 1 AXE": [
    "BAIER 1 AXE car/SUV trailer",
    "Ρυμουλκούμενο αυτοκινήτου/SUV BAIER 1 AXE",
    "Prikolica za automobil/SUV BAIER 1 AXE"
  ],
  "М 6": [
    "M 6",
    "M 6",
    "M 6"
  ],
  "NPE 9.95 Електро": [
    "NPE 9.95 — Electric",
    "NPE 9.95 — Ηλεκτρικό",
    "NPE 9.95 — Električni"
  ],
  "NPD12 Дизел": [
    "NPD12 — Diesel",
    "NPD12 — Πετρελαιοκίνητο",
    "NPD12 — Dizel"
  ],
  "NPE 17.1 Хибрид": [
    "NPE 17.1 — Hybrid",
    "NPE 17.1 — Υβριδικό",
    "NPE 17.1 — Hibridni"
  ],
  "NPD 15.5  Дизел": [
    "NPD 15.5 — Diesel",
    "NPD 15.5 — Πετρελαιοκίνητο",
    "NPD 15.5 — Dizel"
  ],
  "NPE 8 Електро": [
    "NPE 8 — Electric",
    "NPE 8 — Ηλεκτρικό",
    "NPE 8 — Električni"
  ],
  "NPE 5.85 Електро": [
    "NPE 5.85 — Electric",
    "NPE 5.85 — Ηλεκτρικό",
    "NPE 5.85 — Električni"
  ],
  "NPE 10.2 Електро": [
    "NPE 10.2 — Electric",
    "NPE 10.2 — Ηλεκτρικό",
    "NPE 10.2 — Električni"
  ],
  "SDATV-14- HIBRID": [
    "SDATV-14 — Hybrid",
    "SDATV-14 — Υβριδικό",
    "SDATV-14 — Hibridni"
  ],
  "Е 6.0": [
    "E 6.0",
    "E 6.0",
    "E 6.0"
  ],
  "Автокран DEMAG AC 40-1 City   6х6х6": [
    "DEMAG AC 40-1 City 6x6x6 mobile crane",
    "Κινητός γερανός DEMAG AC 40-1 City 6x6x6",
    "Auto-dizalica DEMAG AC 40-1 City 6x6x6"
  ],
  "КОФА Телескопичен  товарач Dieci": [
    "Dieci telehandler bucket",
    "Κάδος τηλεσκοπικού φορτωτή Dieci",
    "Kašika za telehendler Dieci"
  ],
  "NPE 8.2 Електро": [
    "NPE 8.2 — Electric",
    "NPE 8.2 — Ηλεκτρικό",
    "NPE 8.2 — Električni"
  ],
  "полуремарке GOLDHOFER": [
    "GOLDHOFER semi-trailer",
    "Ημιρυμουλκούμενο GOLDHOFER",
    "Poluprikolica GOLDHOFER"
  ],
  "NPD 14.5  Дизел": [
    "NPD 14.5 — Diesel",
    "NPD 14.5 — Πετρελαιοκίνητο",
    "NPD 14.5 — Dizel"
  ],
  "СИТРОЕН С2  1,4 HDI": [
    "CITROËN C2 1,4 HDI",
    "CITROËN C2 1,4 HDI",
    "CITROËN C2 1,4 HDI"
  ],
  "NPE 6.8 Електро": [
    "NPE 6.8 — Electric",
    "NPE 6.8 — Ηλεκτρικό",
    "NPE 6.8 — Električni"
  ],
  "Ремарке за камион MAFI 1110-DBR": [
    "MAFI 1110-DBR truck trailer",
    "Ρυμουλκούμενο φορτηγού MAFI 1110-DBR",
    "Prikolica za kamion MAFI 1110-DBR"
  ],
  "Чистачка Power BOSS": [
    "Power BOSS sweeper",
    "Σάρωθρο Power BOSS",
    "Mašina za čišćenje Power BOSS"
  ],
  "КТ20": [
    "KT20",
    "KT20",
    "KT20"
  ],
  "IVECO EVROCARGO 120е 240 автовоз пътна помощ": [
    "IVECO EVROCARGO 120e 240 vehicle transporter / recovery truck",
    "Όχημα μεταφοράς αυτοκινήτων / οδικής βοήθειας IVECO EVROCARGO 120e 240",
    "IVECO EVROCARGO 120e 240 — transporter vozila / šlep vozilo"
  ],
  "Ремарке за /кола/ джип/ бус/ камион VLEMMIX V3A-  1вид": [
    "VLEMMIX V3A trailer for car/SUV/van/truck — type 1",
    "Ρυμουλκούμενο αυτοκινήτου/SUV/βαν/φορτηγού VLEMMIX V3A — τύπος 1",
    "Prikolica za automobil/SUV/kombi/kamion VLEMMIX V3A — tip 1"
  ],
  "Ремарке за /кола/ джип/ бус/ камион VLEMMIX V3A-  2 вид": [
    "VLEMMIX V3A trailer for car/SUV/van/truck — type 2",
    "Ρυμουλκούμενο αυτοκινήτου/SUV/βαν/φορτηγού VLEMMIX V3A — τύπος 2",
    "Prikolica za automobil/SUV/kombi/kamion VLEMMIX V3A — tip 2"
  ],
  "NPD 14.5 Дизел": [
    "NPD 14.5 — Diesel",
    "NPD 14.5 — Πετρελαιοκίνητο",
    "NPD 14.5 — Dizel"
  ],
  "КТ42": [
    "KT42",
    "KT42",
    "KT42"
  ],
  "NPD 12 Дизел": [
    "NPD 12 — Diesel",
    "NPD 12 — Πετρελαιοκίνητο",
    "NPD 12 — Dizel"
  ],
  "Каравана MEYER KG": [
    "MEYER KG caravan",
    "Τροχόσπιτο MEYER KG",
    "Kamp-prikolica MEYER KG"
  ],
  "КАМИОН С КРАН PALFINGER PK 33000C  Mercedes 26.380   6x4": [
    "Mercedes 26.380 6x4 truck with PALFINGER PK 33000C crane",
    "Φορτηγό Mercedes 26.380 6x4 με γερανό PALFINGER PK 33000C",
    "Kamion Mercedes 26.380 6x4 sa dizalicom PALFINGER PK 33000C"
  ],
  "NPD11 Дизел": [
    "NPD11 — Diesel",
    "NPD11 — Πετρελαιοκίνητο",
    "NPD11 — Dizel"
  ],
  "ШКОДА ФАБИЯ 1,9 SDI": [
    "ŠKODA FABIA 1,9 SDI",
    "ŠKODA FABIA 1,9 SDI",
    "ŠKODA FABIA 1,9 SDI"
  ],
  "ФОРД РЕЙНДЖЪР 2.2 TDCI": [
    "FORD RANGER 2.2 TDCI",
    "FORD RANGER 2.2 TDCI",
    "FORD RANGER 2.2 TDCI"
  ],
  "АВТОКРАН DEMAG AC 40-1 City 6x6x6": [
    "DEMAG AC 40-1 City 6x6x6 mobile crane",
    "Κινητός γερανός DEMAG AC 40-1 City 6x6x6",
    "Auto-dizalica DEMAG AC 40-1 City 6x6x6"
  ],
  "NPE 17.1 Електро": [
    "NPE 17.1 — Electric",
    "NPE 17.1 — Ηλεκτρικό",
    "NPE 17.1 — Električni"
  ],
  "NPE 17.3   Електро": [
    "NPE 17.3 — Electric",
    "NPE 17.3 — Ηλεκτρικό",
    "NPE 17.3 — Električni"
  ],
  "NPE 10 Електро": [
    "NPE 10 — Electric",
    "NPE 10 — Ηλεκτρικό",
    "NPE 10 — Električni"
  ],
  "Мотокар TOYOTA 7FDA 50": [
    "TOYOTA 7FDA 50 forklift",
    "Περονοφόρο TOYOTA 7FDA 50",
    "Viljuškar TOYOTA 7FDA 50"
  ],
  "NPD16 Дизел": [
    "NPD16 — Diesel",
    "NPD16 — Πετρελαιοκίνητο",
    "NPD16 — Dizel"
  ],
  "NPE 7.8  Eлектро": [
    "NPE 7.8 — Electric",
    "NPE 7.8 — Ηλεκτρικό",
    "NPE 7.8 — Električni"
  ],
  "NPD18 Дизел": [
    "NPD18 — Diesel",
    "NPD18 — Πετρελαιοκίνητο",
    "NPD18 — Dizel"
  ],
  "Мотокар Linde H25D Dissel": [
    "Linde H25D diesel forklift",
    "Πετρελαιοκίνητο περονοφόρο Linde H25D",
    "Dizel viljuškar Linde H25D"
  ],
  "NPE 12.8  Електро": [
    "NPE 12.8 — Electric",
    "NPE 12.8 — Ηλεκτρικό",
    "NPE 12.8 — Električni"
  ],
  "Мотоциклет BMW K 1200 LT": [
    "BMW K 1200 LT motorcycle",
    "Μοτοσικλέτα BMW K 1200 LT",
    "Motocikl BMW K 1200 LT"
  ],
  "Електроагрегат Atlas Copco": [
    "Atlas Copco generator set",
    "Ηλεκτροπαραγωγό ζεύγος Atlas Copco",
    "Agregat Atlas Copco"
  ],
  "Мотокар LINDE H50T": [
    "LINDE H50T forklift",
    "Περονοφόρο LINDE H50T",
    "Viljuškar LINDE H50T"
  ],
  "АУДИ А4 20 TDI Куатро": [
    "AUDI A4 20 TDI quattro",
    "AUDI A4 20 TDI quattro",
    "AUDI A4 20 TDI quattro"
  ],
  "MERCEDES BENZ ACTROS 2532  6x2  автовоз пътна помощ": [
    "MERCEDES BENZ ACTROS 2532 6x2 vehicle transporter / recovery truck",
    "Όχημα μεταφοράς αυτοκινήτων / οδικής βοήθειας MERCEDES BENZ ACTROS 2532 6x2",
    "MERCEDES BENZ ACTROS 2532 6x2 — transporter vozila / šlep vozilo"
  ],
  "Мотоциклет YAMAHA XJ 900 S": [
    "YAMAHA XJ 900 S motorcycle",
    "Μοτοσικλέτα YAMAHA XJ 900 S",
    "Motocikl YAMAHA XJ 900 S"
  ],
  "Компресор Inger Soll-Rand W1050": [
    "Inger Soll-Rand W1050 compressor",
    "Συμπιεστής Inger Soll-Rand W1050",
    "Kompresor Inger Soll-Rand W1050"
  ],
  "Мотоциклет YAMAHA TENERE 500": [
    "YAMAHA TENERE 500 motorcycle",
    "Μοτοσικλέτα YAMAHA TENERE 500",
    "Motocikl YAMAHA TENERE 500"
  ],
  "NPD 18.5 Дизел": [
    "NPD 18.5 — Diesel",
    "NPD 18.5 — Πετρελαιοκίνητο",
    "NPD 18.5 — Dizel"
  ],
  "Автокран LIEBHERR LTF 1045-4.1  8х4": [
    "LIEBHERR LTF 1045-4.1 8x4 mobile crane",
    "Κινητός γερανός LIEBHERR LTF 1045-4.1 8x4",
    "Auto-dizalica LIEBHERR LTF 1045-4.1 8x4"
  ]
};
const bgTitles: Readonly<Record<string,string>> = {
  "NPE17.1  Eлектро": "NPE17.1  Електро",
  "SDATV22.80- HYBRID": "SDATV22.80- Хибрид",
  "SDATV30- HYBRID": "SDATV30- Хибрид",
  "Teupen Leo 30 T-- HYBRID": "Teupen Leo 30 T-- Хибрид",
  "NPE14.5 Eлектро": "NPE14.5 Електро",
  "SDATV-14- HIBRID": "SDATV-14- Хибрид",
  "NPE 7.8  Eлектро": "NPE 7.8  Електро",
  "Мотокар Linde H25D Dissel": "Мотокар Linde H25D Дизел"
};
const specificationLabels: Readonly<Record<string,Translation>> = {
  "Товароподемност:": [
    "Load capacity",
    "Ικανότητα φορτίου",
    "Nosivost"
  ],
  "Макс. работна височина": [
    "Max. working height",
    "Μέγ. ύψος εργασίας",
    "Maks. radna visina"
  ],
  "Собствено тегло:": [
    "Unladen weight",
    "Ίδιο βάρος",
    "Sopstvena masa"
  ],
  "Широчина:": [
    "Width",
    "Πλάτος",
    "Širina"
  ],
  "Дължина:": [
    "Length",
    "Μήκος",
    "Dužina"
  ],
  "Височина:": [
    "Height",
    "Ύψος",
    "Visina"
  ],
  "Макс. височина на платформата": [
    "Max. platform height",
    "Μέγ. ύψος πλατφόρμας",
    "Maks. visina platforme"
  ],
  "4x4": [
    "4x4",
    "4x4",
    "4x4"
  ],
  "Макс. странично достигане:": [
    "Max. horizontal reach",
    "Μέγ. οριζόντια εμβέλεια",
    "Maks. bočni dohvat"
  ],
  "Стабилизатори": [
    "Outriggers",
    "Σταθεροποιητές",
    "Stabilizatori"
  ],
  "Максимална широчина с разпънати стабилизатори:": [
    "Max. width with outriggers extended",
    "Μέγ. πλάτος με ανεπτυγμένους σταθεροποιητές",
    "Maks. širina sa izvučenim stabilizatorima"
  ],
  "Дължина (без вилици/кофа):": [
    "Length (without forks/bucket)",
    "Μήκος (χωρίς περόνες/κάδο)",
    "Dužina (bez viljuški/kašike)"
  ],
  "Дължина (без вилици):": [
    "Length (without forks)",
    "Μήκος (χωρίς περόνες)",
    "Dužina (bez viljuški)"
  ],
  "Дължина на основната стрела:": [
    "Main boom length",
    "Μήκος κύριου βραχίονα",
    "Dužina glavne strele"
  ],
  "Височина (с предпазен таван):": [
    "Height (with overhead guard)",
    "Ύψος (με προστατευτική οροφή)",
    "Visina (sa zaštitnim krovom)"
  ],
  "Собствено тегло с баласт:": [
    "Unladen weight with ballast",
    "Ίδιο βάρος με έρμα",
    "Sopstvena masa sa balastom"
  ],
  "Брой оси:": [
    "Number of axles",
    "Αριθμός αξόνων",
    "Broj osovina"
  ]
};
const specificationValues: Readonly<Record<string,Translation>> = {
  "Да":["Yes","Ναι","Da"],
  "Не":["No","Όχι","Ne"]
};
const categoryAliases: Readonly<Record<string,string>> = {"self-propelled-platforms":"self-propelled-boom-lifts","tractor-units":"tractors"};
export function localizeLegacyCategory(category:EquipmentCategory,locale:Locale):EquipmentCategory {
  const translated=localizeCategory({...category,slug:Object.hasOwn(categoryAliases,category.slug)?categoryAliases[category.slug]:category.slug},locale);
  return {...category,name:translated.name};
}
export function localizeLegacyTitle(title:string,locale:Locale):string {
  if(locale==="bg")return Object.hasOwn(bgTitles,title)?bgTitles[title]:title;
  return Object.hasOwn(titleTranslations,title)?titleTranslations[title][index[locale]]:title;
}
export function localizeLegacySpecification(spec:MachineSpecification,locale:Locale):MachineSpecification {
  if(locale==="bg")return {...spec};
  const label=Object.hasOwn(specificationLabels,spec.label)?specificationLabels[spec.label][index[locale]]:spec.label;
  const value=typeof spec.value==="string"&&Object.hasOwn(specificationValues,spec.value)?specificationValues[spec.value][index[locale]]:spec.value;
  return {...spec,label,value};
}
