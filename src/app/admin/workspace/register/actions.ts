"use server";

import {parseBulgarianDate} from "@/lib/admin/bulgarian-date";
import { redirect } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";

const base = "/admin/workspace/register";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createRegisterEntry(data: FormData) {
  const staff = await requireStaffPage("registry:write");
  const direction = String(data.get("direction") ?? "");
  const number = String(data.get("number") ?? "").trim();
  const date = parseBulgarianDate(String(data.get("date") ?? ""));
  const subject = String(data.get("subject") ?? "").trim();
  const assigned = String(data.get("assigned") ?? "");
  if (!["incoming","outgoing"].includes(direction) || !number || number.length > 80 || !subject || subject.length > 300 || !date || (assigned && !uuid.test(assigned))) redirect(base+"?result=invalid");
  const { error } = await staff.client.rpc("admin_v3_register_create", { p_direction: direction, p_number: number, p_date: date, p_subject: subject, p_assigned_to: assigned || null });
  redirect(base + (error ? error.code === "23505" ? "?result=duplicate" : "?result=error" : "?result=created"));
}

export async function updateRegisterEntry(data: FormData) {
  const staff = await requireStaffPage("registry:write");
  const id = String(data.get("id") ?? "");
  const status = String(data.get("status") ?? "");
  const assigned = String(data.get("assigned") ?? "");
  const version = Number(data.get("version"));
  if (!uuid.test(id) || !["new","processing","completed"].includes(status) || (assigned && !uuid.test(assigned)) || !Number.isSafeInteger(version) || version < 1 || version > 2147483647) redirect(base+"?result=invalid");
  const { error } = await staff.client.rpc("admin_v3_register_update", { p_id: id, p_status: status, p_assigned_to: assigned || null, p_version: version });
  redirect(base + (error ? error.code === "40001" ? "?result=conflict" : "?result=error" : "?result=updated"));
}
