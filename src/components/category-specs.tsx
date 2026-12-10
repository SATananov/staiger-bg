import type { Locale } from "@/config/locales";
import type { EquipmentCategory } from "@/types/equipment";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { VisualMedia } from "@/components/visuals";
import { Button, categoryGallery } from "@/components/ui";
const fields = {
  capacity:["Товароподемност","Load capacity","Ικανότητα φορτίου","Nosivost"],
  height:["Работна височина","Working height","Ύψος εργασίας","Radna visina"],
  reach:["Страничен обсег","Horizontal reach","Οριζόντια εμβέλεια","Bočni dohvat"],
  boom:["Дължина на стрелата","Boom length","Μήκος βραχίονα","Dužina strele"],
  weight:["Собствено тегло","Machine weight","Βάρος μηχανήματος","Masa mašine"],
  ballast:["Тегло с баласт","Ballasted weight","Βάρος με αντίβαρα","Masa sa balastom"],
  dimensions:["Размери","Dimensions","Διαστάσεις","Dimenzije"],
  platform:["Размери на платформата","Platform dimensions","Διαστάσεις πλατφόρμας","Dimenzije platforme"],
  power:["Задвижване","Drive type","Τύπος κίνησης","Pogon"],
  axles:["Брой оси","Number of axles","Αριθμός αξόνων","Broj osovina"],
  pressure:["Работно налягане","Operating pressure","Πίεση λειτουργίας","Radni pritisak"],
  flow:["Дебит","Flow rate","Παροχή","Protok"],
  model:["Марка и модел","Make and model","Μάρκα και μοντέλο","Marka i model"],
  year:["Година","Year","Έτος","Godina"],
  mileage:["Пробег","Mileage","Χιλιόμετρα","Kilometraža"],
} as const;
type Field = keyof typeof fields;
const schemas: Record<string, Field[]> = {
  "mobile-cranes":["capacity","boom","weight","ballast"],
  "truck-mounted-platforms":["height","capacity","reach","weight"],
  "self-propelled-boom-lifts":["height","capacity","reach","power","weight"],
  "scissor-lifts":["height","capacity","platform","power","dimensions","weight"],
  "trailer-mounted-platforms":["height","capacity","reach","dimensions","weight"],
  "tracked-platforms":["height","capacity","reach","power","weight"],
  telehandlers:["height","capacity","reach","weight"],
  forklifts:["height","capacity","power","dimensions","weight"],
  "forklifts-and-other":["height","capacity","power","dimensions","weight"],
  "heavy-transport":["capacity","dimensions","axles"],
  trucks:["model","year","capacity","mileage","axles"], tractors:["model","year","mileage","axles"],
  trailers:["capacity","dimensions","axles"], excavators:["model","year","weight","power"],
  compressors:["model","pressure","flow","power"], "cars-and-suvs":["model","year","mileage","power"],
  vans:["model","year","mileage","capacity"], containers:["dimensions","weight"],
};
export function CategorySpecs({category,locale}:{category:EquipmentCategory;locale:Locale}) {
 const t=getDictionary(locale),idx=({bg:0,en:1,el:2,sr:3} as const)[locale];
 const parameters=schemas[category.slug]??["model","dimensions","weight"];
 return <section className="category-overview" aria-labelledby="category-spec-heading"><VisualMedia images={categoryGallery(category,locale)} locale={locale} className="category-overview__media" priority sizes="(max-width: 767px) 100vw, 40vw"/><div className="category-overview__body"><p className="eyebrow">{t.labels.planned}</p><h2 id="category-spec-heading">{t.labels.specTitle}</h2><p>{t.labels.categorySpecIntro}</p><dl className="category-spec-list">{parameters.map(field=><div key={field}><dt>{fields[field][idx]}</dt><dd>{t.labels.pendingReview}</dd></div>)}</dl><Button href={hrefFor(locale,"/contacts")}>{t.actions.contact} →</Button></div></section>;
}
