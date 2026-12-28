import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function requireRentalAccess(staff: StaffContext) {
 const check=async (action:string)=>{
  const {data,error}=await staff.client.rpc("staff_v7_rental_check",{p_key:"rentals.requests."+action});
  return !error && data===true;
 };
 const [read,manage,reply]=await Promise.all([check("read"),check("manage"),check("reply")]);
 if(!read) redirect("/admin/denied");
 return {manage,reply};
}
