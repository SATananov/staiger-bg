import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame} from "../../admin-ui";
import {SitePagesDashboard} from "./site-pages-dashboard";

export const dynamic="force-dynamic";
export default async function Pages(){
 const staff=await requireStaffPage("content:draft");
 return <AdminFrame signedIn staff={staff}><SitePagesDashboard client={staff.client}/></AdminFrame>;
}
