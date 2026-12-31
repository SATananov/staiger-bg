import {readHoliday} from "@/lib/holiday/public";
import {sofiaDay} from "@/lib/holiday/model";
import type {Locale} from "@/config/locales";
import {HolidayExperience} from "./holiday-experience";
export async function HolidayPublic({locale,bannerOnly=false}:{locale:Locale;bannerOnly?:boolean}){
 const config=await readHoliday();
 if(!config)return null;
 return <HolidayExperience locale={locale} bannerOnly={bannerOnly} config={config} initialDay={sofiaDay(new Date())}/>;
}
