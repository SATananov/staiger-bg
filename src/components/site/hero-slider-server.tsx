import type {Locale} from "@/config/locales";
import {publishedHero} from "@/lib/site-content/hero-public";
import {HeroSlider} from "./hero-slider";
export async function HeroSliderServer({locale}:{locale:Locale}){
 const result=await publishedHero();
 return <HeroSlider locale={locale} content={result?.content??null} version={result?.version??0}/>;
}
