import {requireStaffPage} from "@/lib/admin/access";
import {EmployeeDossier,type DossierParams} from "./dossier";
export const dynamic="force-dynamic";
export default async function ProfilePage({searchParams}:{searchParams:Promise<DossierParams>}){
  const staff=await requireStaffPage("presence:touch");
  return <EmployeeDossier staff={staff} target={staff.userId} self params={await searchParams}/>;
}
