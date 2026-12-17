import {notFound,redirect} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {UUID} from "@/lib/admin/dossier-model";
import {EmployeeDossier,type DossierParams} from "../../profile/dossier";
export const dynamic="force-dynamic";
export default async function StaffDossierPage({params,searchParams}:{params:Promise<{userId:string}>;searchParams:Promise<DossierParams>}){
  const staff=await requireStaffPage("staff:manage");
  const {userId}=await params;
  if(!UUID.test(userId))notFound();
  if(userId===staff.userId)redirect("/admin/profile");
  return <EmployeeDossier staff={staff} target={userId} self={false} params={await searchParams}/>;
}
