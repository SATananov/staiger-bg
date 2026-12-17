"use server";
import {redirect} from "next/navigation";
import sharp from "sharp";
import {requireStaffPage} from "@/lib/admin/access";
import {UUID} from "@/lib/admin/dossier-model";

export async function saveAvatar(form:FormData):Promise<void>{
  const self=form.get("self")==="true";
  const staff=await requireStaffPage(self?"presence:touch":"staff:manage");
  const target=self?staff.userId:String(form.get("userId")??"");
  if(!UUID.test(target))redirect("/admin/staff");
  const finish=(result:string):never=>redirect((self?"/admin/profile":`/admin/staff/${target}`)+"?tab=overview&result="+result);
  const version=String(form.get("avatarVersion")??"");
  if(!/^\d+$/.test(version)||!Number.isSafeInteger(Number(version))||Number(version)>=2147483647)finish("invalid");
  const operation=form.get("operation");
  let image:string|null=null;
  if(operation==="upload"){
    const input=form.get("image");
    if(!(input instanceof File)||input.size<1||input.size>700000||!["image/jpeg","image/png","image/webp"].includes(input.type))return finish("image_invalid");
    try{
      const source=sharp(Buffer.from(await input.arrayBuffer()),{limitInputPixels:16000000,failOn:"error",animated:false});
      const metadata=await source.metadata();
      if(!metadata.format||!["jpeg","png","webp"].includes(metadata.format)||(metadata.pages??1)>1)throw new Error("Invalid image");
      const bytes=await source.rotate().resize(256,256,{fit:"cover"}).webp({quality:82}).toBuffer();
      if(bytes.length>90000)throw new Error("Too large");
      image=bytes.toString("base64");
    }catch{return finish("image_invalid");}
  }else if(operation!=="remove")return finish("invalid");
  const {error}=await staff.client.rpc("admin_v32_save_avatar",{p_target:target,p_image:image,p_expected_version:Number(version)});
  if(error)finish(error.code==="40001"?"conflict":"error");
  finish(operation==="remove"?"avatar_removed":"avatar_saved");
}
