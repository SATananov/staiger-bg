"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaffAccess } from "@/lib/admin/access";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const field = (form: FormData, key: string, limit = 3000) => { const value = form.get(key); return typeof value === "string" ? value.slice(0, limit) : ""; };
function fail(machineId: string, code?: string): never { redirect(`/admin/workspace/machines/${machineId}?error=${code === "40001" ? "conflict" : code === "55000" ? "revision_required" : "document_operation_failed"}`); }

export async function removeTechnicalDocument(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft"); if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  const machineId=field(form,"machineId",36), familyId=field(form,"familyId",36), rowVersion=Number(field(form,"rowVersion",20));
  if (!uuid.test(machineId)||!uuid.test(familyId)||!Number.isSafeInteger(rowVersion)) redirect("/admin/denied");
  const {error}=await access.context.client.rpc("phase084_remove_machine_document",{p_machine_id:machineId,p_family_id:familyId,p_expected_version:rowVersion});
  if(error) fail(machineId,error.code); revalidatePath(`/admin/workspace/machines/${machineId}`); redirect(`/admin/workspace/machines/${machineId}?saved_documents=removed`);
}

export async function attachTechnicalDocument(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft"); if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  const machineId=field(form,"machineId",36), versionId=field(form,"versionId",36), rowVersion=Number(field(form,"rowVersion",20));
  if (!uuid.test(machineId)||!uuid.test(versionId)||!Number.isSafeInteger(rowVersion)) redirect("/admin/denied");
  const {error}=await access.context.client.rpc("phase084_attach_machine_document",{p_machine_id:machineId,p_version_id:versionId,p_expected_version:rowVersion,p_editor_manageable:false});
  if(error) fail(machineId,error.code); revalidatePath(`/admin/workspace/machines/${machineId}`); redirect(`/admin/workspace/machines/${machineId}?saved_documents=attached`);
}

export async function attachTechnicalDocumentToOffering(form: FormData): Promise<void> {
  const access=await getStaffAccess("content:draft");if(!access.ok)redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
  const machineId=field(form,"machineId",36),listingId=field(form,"listingId",36),versionId=field(form,"versionId",36),rowVersion=Number(field(form,"rowVersion",20));
  if(!uuid.test(machineId)||!uuid.test(listingId)||!uuid.test(versionId)||!Number.isSafeInteger(rowVersion))redirect("/admin/denied");
  const {error}=await access.context.client.rpc("phase084_attach_listing_document",{p_machine_id:machineId,p_listing_id:listingId,p_version_id:versionId,p_expected_version:rowVersion});
  if(error)fail(machineId,error.code);revalidatePath(`/admin/workspace/machines/${machineId}`);redirect(`/admin/workspace/machines/${machineId}?saved_documents=offering`);
}

export async function updateTechnicalDocument(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft"); if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  const machineId=field(form,"machineId",36), familyId=field(form,"familyId",36), rowVersion=Number(field(form,"rowVersion",20));
  if (!uuid.test(machineId)||!uuid.test(familyId)||!Number.isSafeInteger(rowVersion)) redirect("/admin/denied");
  const locales=["bg-BG","en-GB","el-GR","sr-Latn-RS"] as const;
  const metadata:Record<string,unknown>={classification:field(form,"classification",80),document_language:field(form,"documentLanguage",35),
    title_by_locale:Object.fromEntries(locales.map(locale=>[locale,field(form,`title_${locale}`,200)])),
    description_by_locale:Object.fromEntries(locales.map(locale=>[locale,field(form,`description_${locale}`,3000)]))};
  const manufacturerAction=field(form,"manufacturerAction",12), manufacturerId=field(form,"manufacturerId",36);
  const modelAction=field(form,"modelAction",12), applicableModel=field(form,"applicableModel",160);
  if(manufacturerAction==="set"){if(!uuid.test(manufacturerId))redirect(`/admin/workspace/machines/${machineId}?error=document_operation_failed`);metadata.manufacturer_id=manufacturerId;}
  else if(manufacturerAction==="clear")metadata.manufacturer_id=null;
  else if(manufacturerAction!=="unchanged")redirect("/admin/denied");
  if(modelAction==="set"){if(!applicableModel.trim())redirect(`/admin/workspace/machines/${machineId}?error=document_operation_failed`);metadata.applicable_model=applicableModel;}
  else if(modelAction==="clear")metadata.applicable_model=null;
  else if(modelAction!=="unchanged")redirect("/admin/denied");
  const {error}=await access.context.client.rpc("phase084_update_document_metadata",{p_machine_id:machineId,p_family_id:familyId,p_expected_version:rowVersion,p_metadata:metadata});
  if(error) fail(machineId,error.code); revalidatePath(`/admin/workspace/machines/${machineId}`); redirect(`/admin/workspace/machines/${machineId}?saved_documents=metadata`);
}

export async function moveTechnicalDocument(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft"); if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  const machineId=field(form,"machineId",36), target=field(form,"versionId",36), direction=field(form,"direction",4), rowVersion=Number(field(form,"rowVersion",20));
  const ids=form.getAll("orderVersionId").filter((value):value is string=>typeof value==="string");
  if(!uuid.test(machineId)||!uuid.test(target)||!Number.isSafeInteger(rowVersion)||ids.length>200||ids.some(id=>!uuid.test(id))||!(["up","down"].includes(direction))) redirect("/admin/denied");
  const index=ids.indexOf(target), next=direction==="up"?index-1:index+1;
  if(index<0||next<0||next>=ids.length) redirect(`/admin/workspace/machines/${machineId}?error=document_operation_failed`);
  [ids[index],ids[next]]=[ids[next]!,ids[index]!];
  const {error}=await access.context.client.rpc("phase084_reorder_machine_documents",{p_machine_id:machineId,p_version_ids:ids,p_expected_version:rowVersion});
  if(error) fail(machineId,error.code); revalidatePath(`/admin/workspace/machines/${machineId}`); redirect(`/admin/workspace/machines/${machineId}?saved_documents=reordered`);
}

export async function classifyStaleTechnicalDocument(form: FormData): Promise<void> {
  const access=await getStaffAccess("content:draft"); if(!access.ok) redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
  if(!access.context.roles.some(role=>role==="owner"||role==="admin")) redirect("/admin/denied");
  const machineId=field(form,"machineId",36),assetId=field(form,"assetId",36);
  if(!uuid.test(machineId)||!uuid.test(assetId)) redirect("/admin/denied");
  const {error}=await access.context.client.rpc("phase084_classify_stale_document_recovery",{p_asset_id:assetId});
  if(error) fail(machineId,error.code); revalidatePath(`/admin/workspace/machines/${machineId}`); redirect(`/admin/workspace/machines/${machineId}?saved_documents=recovery`);
}

export async function retireIncompleteTechnicalDocument(form: FormData): Promise<void> {
  const access=await getStaffAccess("content:draft"); if(!access.ok) redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
  if(!access.context.roles.some(role=>role==="owner"||role==="admin")) redirect("/admin/denied");
  const machineId=field(form,"machineId",36),assetId=field(form,"assetId",36);
  if(!uuid.test(machineId)||!uuid.test(assetId)) redirect("/admin/denied");
  const {error}=await access.context.client.rpc("phase084_retire_incomplete_document",{p_asset_id:assetId});
  if(error) fail(machineId,error.code); revalidatePath(`/admin/workspace/machines/${machineId}`); redirect(`/admin/workspace/machines/${machineId}?saved_documents=retired`);
}
