"use server";

import { revalidatePath } from "next/cache";
import { sendNotificationEmailsLater } from "@/lib/email/deliver";
import { createClient } from "@/lib/supabase/server";
import {
  maintenanceIdSchema,
  raiseMaintenanceSchema,
  updateMaintenanceSchema,
  type RaiseMaintenanceInput,
  type UpdateMaintenanceInput,
} from "@/lib/validation/maintenance";
import { dbErrorKey, fromZodError, type ActionResult } from "./result";

// H3 maintenance requests. The actions check the input with the shared
// schemas; the database functions check the caller, the tenancy, the photos,
// the limits and what can follow what again.

/**
 * The tenant reports a problem. The browser has already uploaded the photos
 * to the request's folder; the database checks they are there. The landlord
 * side is told in the app and by email.
 */
export async function raiseMaintenanceRequest(input: RaiseMaintenanceInput): Promise<ActionResult<{ id: string }>> {
  const parsed = raiseMaintenanceSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("raise_maintenance_request", {
    p_id: v.id,
    p_tenancy_id: v.tenancyId,
    p_category: v.category,
    p_priority: v.priority,
    p_description: v.description,
    p_photo_paths: v.photoPaths,
  });
  if (error || !data) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true, data: { id: data } };
}

/**
 * The landlord side starts work, adds a progress note, marks it done or
 * declines it. The tenant is told; the note stays on the request's page.
 */
export async function updateMaintenanceRequest(input: UpdateMaintenanceInput): Promise<ActionResult> {
  const parsed = updateMaintenanceSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_maintenance_request", {
    p_id: v.id,
    p_status: v.status,
    p_note: v.note ?? null,
  });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true };
}

/** The tenant withdraws a request nobody has started on. Tells nobody. */
export async function withdrawMaintenanceRequest(id: string): Promise<ActionResult> {
  const parsed = maintenanceIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: "generic" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_maintenance_request", { p_id: parsed.data });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true };
}

/**
 * Marks the caller's notifications about one request as read, when its page
 * is opened. No revalidation: the bell updates itself (Realtime and the read
 * event).
 */
export async function markMaintenanceNotificationsRead(id: string): Promise<ActionResult> {
  const parsed = maintenanceIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: "generic" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_maintenance_notifications_read", { p_id: parsed.data });
  if (error) return { ok: false, error: dbErrorKey(error) };
  return { ok: true };
}
