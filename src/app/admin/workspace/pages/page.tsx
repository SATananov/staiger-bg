import HolidayAdminLink from "next/link";
import holidayStyles from "./holiday/editor.module.css";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame} from "../../admin-ui";
import {SitePagesDashboard} from "./site-pages-dashboard";

export const dynamic="force-dynamic";
export default async function Pages(){
 const staff=await requireStaffPage("content:draft");
 return <AdminFrame signedIn staff={staff}><p><HolidayAdminLink className={holidayStyles.link} href="/admin/workspace/pages/holiday">Празнична визия</HolidayAdminLink></p><SitePagesDashboard client={staff.client}/></AdminFrame>;
}
