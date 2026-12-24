"use server";
import {getStaffAccess} from "@/lib/admin/access";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clean=(value:FormDataEntryValue|null,max:number)=>typeof value==="string"?value.trim().slice(0,max):"";

export async function savePublishedSpecRevision(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  const machineId = clean(form.get("machineId"), 36); const expectedVersion = Number(form.get("rowVersion"));
  const ids = form.getAll("definitionId").filter((value): value is string => typeof value === "string");
  if (!uuid.test(machineId) || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1 || ids.length > 200 || ids.some((id) => !uuid.test(id))) redirect(`/admin/workspace/machines/${machineId}/specification-revision?error=invalid`);
  const values = ids.map((id) => {
    const prefix = `spec_${id}`; const get = (key: string) => form.get(`${prefix}_${key}`);
    const optional = (key: string) => { const v = get(key); return typeof v === "string" && v !== "" ? v : null; };
    const dimensions = Object.fromEntries((["length", "width", "height", "depth"] as const).flatMap((key) => {
      const value = optional(key); const unitValue = get(`${key}_unit`);
      const unit = typeof unitValue === "string" ? unitValue : "";
      if (value === null && !unit) return [];
      if (value === null || !unit) redirect(`/admin/workspace/machines/${machineId}/specification-revision?error=invalid`);
      return [[key, { value, unit }]];
    }));
    const raw = {
      definition_id: id,
      text_value: optional("text"), integer_value: optional("integer"), decimal_value: optional("decimal"),
      boolean_value: optional("boolean"), enum_value: optional("enum"), value_unit: optional("unit"),
      ...(Object.keys(dimensions).length ? { dimensions_value: dimensions } : {}),
    };
    return raw;
  });
  const { error } = await access.context.client.rpc("admin_save_machine_spec_revision", {
    p_machine_id: machineId, p_base_version: expectedVersion, p_draft_version: Number(form.get("draftVersion")), p_values: values,
  });
  if (error) redirect(`/admin/workspace/machines/${machineId}/specification-revision?error=${error.code === "40001" ? "conflict" : "invalid"}`);
  revalidatePath(`/admin/workspace/machines/${machineId}`);
  redirect(`/admin/workspace/machines/${machineId}/specification-revision?saved=1`);
}

export async function finishPublishedSpecRevision(form:FormData):Promise<void>{
 const publish=form.get("publish")==="yes";
 const access=await getStaffAccess(publish?"content:publish":"content:draft");
 if(!access.ok)redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const id=String(form.get("machineId")??""),version=Number(form.get("draftVersion"));
 if(!uuid.test(id)||!Number.isSafeInteger(version)||version<1)redirect("/admin/workspace/machines");
 const {error}=await access.context.client.rpc("admin_finish_machine_spec_revision",{
  p_machine_id:id,p_draft_version:version,p_publish:publish
 });
 const path="/admin/workspace/machines/"+id;
 if(error)redirect(path+"/specification-revision?error=conflict");
 revalidatePath(path);
 redirect(publish?path+"?tab=specifications":path+"/specification-revision?discarded=1");
}
