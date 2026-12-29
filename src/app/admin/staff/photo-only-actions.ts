"use server";
import {redirect} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {UUID} from "@/lib/admin/dossier-model";
export async function savePhotoOnly(form:FormData){
 const staff=await requireStaffPage("staff:manage");
 if(!staff.roles.includes("owner"))redirect("/admin/denied");
 const target=String(form.get("target")??""),enabled=form.get("enabled");
 if(!UUID.test(target)||!["true","false"].includes(String(enabled)))redirect("/admin/staff");
 const {error}=await staff.client.rpc("staff_photo_only_save",{p_target:target,p_enabled:enabled==="true"});
 redirect("/admin/staff/"+target+"?tab=rights&photoOnlyResult="+(error?"error":"saved"));
}
