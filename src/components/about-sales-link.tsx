import Link from "next/link";
import type {Locale} from "@/config/locales";
import {hrefFor} from "@/lib/routes";

const copy={
 bg:{text:"Разгледайте техниката за продажба и сравнете моделите в каталога.",link:"Към продажбите"},
 en:{text:"Explore equipment for sale and compare models in the catalogue.",link:"Explore equipment for sale"},
 el:{text:"Δείτε τον εξοπλισμό προς πώληση και συγκρίνετε μοντέλα στον κατάλογο.",link:"Προς τις πωλήσεις"},
 sr:{text:"Pogledajte opremu na prodaju i uporedite modele u katalogu.",link:"Pogledajte prodaju"}
} satisfies Record<Locale,{text:string;link:string}>;

export function AboutSalesLink({locale}:{locale:Locale}){
 const c=copy[locale];
 return <div><p>{c.text}</p><Link className="text-link" href={hrefFor(locale,"/sales")}>{c.link} →</Link></div>;
}
