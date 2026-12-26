import {readHoliday} from "@/lib/holiday/public";
import {sofiaDay} from "@/lib/holiday/model";
import type {Locale} from "@/config/locales";
import {HolidayExperience} from "./holiday-experience";
export async function HolidayPublic({locale}:{locale:Locale}){
 const config=await readHoliday();
 if(!config)return null;
 return <HolidayExperience locale={locale} config={config} initialDay={sofiaDay(new Date())}/>;
}
