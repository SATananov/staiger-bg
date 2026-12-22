"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";

export async function testEmployeeAction(form:FormData):Promise<void>{
 const staff=await requireStaffPage("staff:manage");
 const action=String(form.get("action")??"");
 const {error}=await staff.client.rpc("admin_test_employee_directory",{
  p_action:action,p_id:action==="create"?null:String(form.get("id")??""),
  p_name:action==="create"?String(form.get("name")??"").trim():null,
  p_title:action==="create"?String(form.get("title")??"").trim():null,
  p_department:action==="create"?String(form.get("department")??"").trim():null
 });
 revalidatePath("/admin/staff/test-directory");
 redirect("/admin/staff/test-directory?result="+(error?"error":"saved"));
}
