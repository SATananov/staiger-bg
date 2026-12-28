"use server";
import {settingsAllowed} from "@/app/admin/staff/settings-access-check";
import {redirect} from "next/navigation";
import sharp from "sharp";
import {requireStaffPage} from "@/lib/admin/access";

export async function saveCompanyLogo(form:FormData):Promise<void>{
  const staff=await requireStaffPage("staff:manage");
  if(!await settingsAllowed(staff,"company.read")||!await settingsAllowed(staff,"company.logo"))redirect("/admin/denied");
  const finish=(code:string):never=>redirect("/admin/workspace/settings?tab=company&result="+code);
  const version=String(form.get("version")??"");
  if(!/^\d+$/.test(version)||!Number.isSafeInteger(Number(version))||Number(version)<1||Number(version)>=2147483647)return finish("invalid");
  const operation=form.get("operation");
  let image:string|null=null;
  if(operation==="upload"){
    const input=form.get("image");
    if(!(input instanceof File)||input.size<1||input.size>700000||!["image/jpeg","image/png","image/webp"].includes(input.type))return finish("image_invalid");
    try{
      const source=sharp(Buffer.from(await input.arrayBuffer()),{limitInputPixels:16000000,failOn:"error",animated:false});
      const metadata=await source.metadata();
      if(!metadata.format||!["jpeg","png","webp"].includes(metadata.format)||(metadata.pages??1)>1)throw new Error("Invalid image");
      const bytes=await source.rotate().resize(600,240,{fit:"contain",background:{r:0,g:0,b:0,alpha:0}}).webp({quality:82}).toBuffer();
      if(bytes.length>180000)throw new Error("Too large");
      image=bytes.toString("base64");
    }catch{return finish("image_invalid");}
  }else if(operation!=="remove")return finish("invalid");
  const {error}=await staff.client.rpc("admin_v33_save_company_logo",{p_image:image,p_expected_version:Number(version)});
  if(error)finish(error.code==="40001"?"conflict":"error");
  finish(operation==="remove"?"logo_removed":"logo_saved");
}
