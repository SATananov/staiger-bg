"use server";
import {requireStaffPage} from "@/lib/admin/access";
import {revalidatePath} from "next/cache";
import {validNavigation,type NavigationContent} from "@/lib/site-navigation/navigation-model";
export async function updateNavigation(action:"save"|"publish"|"use_published",content:NavigationContent|null,version:number){
 if(!["save","publish","use_published"].includes(action))return {error:"Невалидно действие."};
 const staff=await requireStaffPage(action==="publish"?"content:publish":"content:draft");
 if(action==="save"&&!validNavigation(content))return {error:"Проверете надписите и връзките."};
 const {data,error}=await staff.client.rpc("site_navigation_admin",{p_action:action,p_content:action==="save"?content:null,p_version:version});
 if(error)return {error:error.code==="40001"?"Има по-нова версия. Обновете страницата.":"Промяната не успя. Проверете миграцията и правата."};
 if(action==="publish")revalidatePath("/[locale]","layout");
 return {data};
}
