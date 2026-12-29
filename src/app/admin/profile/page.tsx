import {AdminFrame} from "../admin-ui";
import {requireStaffPage} from "@/lib/admin/access";
import {EmployeeDossier,type DossierParams} from "./dossier";
export const dynamic="force-dynamic";
export default async function ProfilePage({searchParams}:{searchParams:Promise<DossierParams>}){
  const staff=await requireStaffPage("presence:touch");
  if(staff.photoOnly)return <AdminFrame signedIn staff={staff}><h1>Моят профил</h1><p>{staff.email}</p><p>Достъп за подаване на снимки.</p></AdminFrame>;
  return <EmployeeDossier staff={staff} target={staff.userId} self params={await searchParams}/>;
}
