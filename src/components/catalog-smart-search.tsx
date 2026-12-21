"use client";
import {useId,useState} from "react";
import {availabilityOptions,availabilityCopy,parseAvailability} from "@/services/catalog-availability";
import Link from "next/link";
import type {Locale} from "@/config/locales";
import type {EquipmentCategory} from "@/types/equipment";
import {getDictionary} from "@/lib/i18n";
import {facetsFor,parseCatalogFilters,technicalParam,type CatalogFacetIndex,type CatalogQuery} from "@/services/catalog-smart-filters";
import {catalogVisualCopy} from "@/services/industrial-catalog";
import styles from "./catalog-landing.module.css";

const copy={
  bg:{title:"Технически филтри",search:"Търсене в каталога",placeholder:"Марка, модел или наименование",sort:"Подреждане",name:"По наименование",min:"От",max:"До",any:"Всички",choose:"Изберете категория, за да видите техническите филтри.",none:"Няма структурирани технически параметри за филтриране.",range:"Налични стойности",invalid:"Проверете въведените технически стойности.",help:"Резултатите включват само машини с посочени стойности, отговарящи на критериите."},
  en:{title:"Technical filters",search:"Search the catalogue",placeholder:"Brand, model or name",sort:"Sort by",name:"By name",min:"From",max:"To",any:"Any",choose:"Select a category to see technical filters.",none:"No structured technical parameters to filter.",range:"Recorded range",invalid:"Check the technical filter values.",help:"Results include only machines with recorded values matching the criteria."},
  el:{title:"Τεχνικά φίλτρα",search:"Αναζήτηση στον κατάλογο",placeholder:"Μάρκα, μοντέλο ή όνομα",sort:"Ταξινόμηση",name:"Κατά όνομα",min:"Από",max:"Έως",any:"Όλα",choose:"Επιλέξτε κατηγορία για τα τεχνικά φίλτρα.",none:"Δεν υπάρχουν δομημένες τεχνικές παράμετροι για φιλτράρισμα.",range:"Καταχωρισμένες τιμές",invalid:"Ελέγξτε τις τιμές των τεχνικών φίλτρων.",help:"Τα αποτελέσματα περιλαμβάνουν μόνο μηχανήματα με καταχωρισμένες τιμές που πληρούν τα κριτήρια."},
  sr:{title:"Tehnički filteri",search:"Pretraga kataloga",placeholder:"Marka, model ili naziv",sort:"Sortiranje",name:"Po nazivu",min:"Od",max:"Do",any:"Sve",choose:"Izaberite kategoriju za tehničke filtere.",none:"Nema strukturiranih tehničkih parametara za filtriranje.",range:"Evidentirane vrednosti",invalid:"Proverite vrednosti tehničkih filtera.",help:"Rezultati uključuju samo mašine sa evidentiranim vrednostima koje ispunjavaju kriterijume."},
} as const;
export function CatalogSmartSearch({locale,categories,query,index,action,selected,fixedCategory=false,availabilityFilter=false}:{
  locale:Locale;categories:EquipmentCategory[];query:CatalogQuery;index:CatalogFacetIndex;action:string;selected:string;fixedCategory?:boolean;availabilityFilter?:boolean
}) {
  const t=getDictionary(locale),c=copy[locale];
  const [category,setCategory]=useState(selected);
  const value=(key:string)=>typeof query[key]==="string"?query[key] as string:"";
  const facets=facetsFor(index,category);
  const applied=category===selected?parseCatalogFilters(query,facets):[];
  const [technicalOpen,setTechnicalOpen]=useState(applied.length>0);
  const technicalId=useId();
  const hasFilters=Boolean(value("q").trim()||value("sort")==="title"||(!fixedCategory&&selected)||applied.length||(availabilityFilter&&parseAvailability(value("availability"))));
  const label=(title:string,unit:string)=>unit?title+" ("+unit+")":title;
  return <form className={styles.search} data-fixed-category={fixedCategory?"true":"false"} data-availability={availabilityFilter?"true":"false"} action={action} method="get">
    <label>{c.search}<input name="q" type="search" defaultValue={value("q").slice(0,120)} maxLength={120} placeholder={c.placeholder}/></label>
    {!fixedCategory&&<label>{t.labels.categories}<select name="category" value={category} onChange={event=>setCategory(event.target.value)}><option value="">{t.labels.allCategories}</option>{categories.map(item=><option key={item.id} value={item.slug}>{item.name}</option>)}</select></label>}
    <label>{c.sort}<select name="sort" defaultValue={value("sort")==="title"?"title":""}><option value="">{t.labels.recommended}</option><option value="title">{c.name}</option></select></label>
    {availabilityFilter&&<label>{availabilityCopy[locale].label}<select name="availability" defaultValue={parseAvailability(value("availability"))}>
      <option value="">{availabilityCopy[locale].all}</option>
      {availabilityOptions.map(status=><option key={status} value={status}>{availabilityCopy[locale][status]}</option>)}
    </select></label>}
    <button className="button button--primary" type="submit">{t.actions.search}</button>
    <div className={styles.technical}>
      <button type="button" className={styles.technicalToggle} aria-expanded={technicalOpen} aria-controls={technicalId} onClick={()=>setTechnicalOpen(open=>!open)}><span aria-hidden="true">{technicalOpen?"▾":"▸"}</span> {c.title}{applied.length>0&&<span className={styles.filterCount}> ({applied.length})</span>}</button>
      <div id={technicalId} hidden={!technicalOpen}>
      {!category?<p>{c.choose}</p>:facets.length===0?<p>{c.none}</p>:<>
        <p>{c.help}</p>
        <div className={styles.technicalGrid}>{facets.map(facet=>{
          const active=applied.find(item=>item.facet.id===facet.id);
          return facet.kind==="number"?<div key={facet.id} className={styles.facet} role="group" aria-label={label(facet.label,facet.unit)}>
            <strong className={styles.facetTitle}>{label(facet.label,facet.unit)}</strong>
            {facet.low!==null&&facet.high!==null&&<small>{c.range}: {facet.low.toLocaleString(locale)} – {facet.high.toLocaleString(locale)}</small>}
            <div className={styles.rangeInputs}>
              <label>{c.min}<input name={technicalParam(facet,"min")} type="number" step="any" defaultValue={active?.min??""}/></label>
              <label>{c.max}<input name={technicalParam(facet,"max")} type="number" step="any" defaultValue={active?.max??""}/></label>
            </div>
          </div>:<div key={facet.id} className={styles.facet} role="group" aria-label={label(facet.label,facet.unit)}><strong className={styles.facetTitle}>{facet.label}</strong><label><span className={styles.srOnly}>{facet.label}</span><select name={technicalParam(facet,"choice")} defaultValue={active?.choice??""}><option value="">{c.any}</option>{facet.choices.map(choice=><option key={choice} value={choice}>{choice}</option>)}</select></label></div>;
        })}</div>
        {applied.some(f=>f.invalid)&&<p role="alert">{c.invalid}</p>}
        <button className="button button--primary" type="submit">{t.actions.search}</button>
      </>}
      </div>
    </div>
    {hasFilters&&<Link className={styles.reset} href={action}>{catalogVisualCopy[locale].reset}</Link>}
  </form>;
}

