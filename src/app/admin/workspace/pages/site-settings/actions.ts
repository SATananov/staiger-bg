"use server";
import {requireStaffPage} from "@/lib/admin/access";
import {revalidatePath} from "next/cache";
import {validSettings,type SiteSettings} from "@/lib/site-settings";
export async function updateSiteSettings(action:"save"|"publish",content:SiteSettings|null,version:number){
 const staff=await requireStaffPage(action==="publish"?"content:publish":"content:draft");
 if(action!=="save"&&action!=="publish")return {error:"Невалидно действие."};
 if(action==="save"&&!validSettings(content))return {error:"Проверете телефоните, имейлите и текстовете."};
 const {data,error}=await staff.client.rpc("site_settings_admin",{p_action:action,p_content:content,p_version:version});
 if(error)return {error:"Промяната не е записана. Обновете страницата и проверете правата и миграцията."};
 if(action==="publish")revalidatePath("/[locale]","layout");
 return {data};
}
