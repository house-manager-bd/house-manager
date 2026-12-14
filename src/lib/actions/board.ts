"use server";

import { revalidatePath } from "next/cache";
import { dhakaMoment, isCutKind } from "@/lib/board";
import { sendNotificationEmailsLater } from "@/lib/email/deliver";
import { createClient } from "@/lib/supabase/server";
import {
  alertIdSchema,
  closeAlertSchema,
  noticeIdSchema,
  postNoticeSchema,
  raiseAlertSchema,
  rentNoticeSchema,
  type CloseAlertInput,
  type PostNoticeInput,
  type RaiseAlertInput,
  type RentNoticeInput,
} from "@/lib/validation/board";
import { dbErrorKey, fromZodError, type ActionResult } from "./result";

// H6 notice board and emergency alerts. The actions check the input with the
// shared schemas; the database functions check the caller, the building and
// every value again, and tell the people concerned (emails go out right after).

/** The landlord side posts a notice to the building's tenants (all, or chosen units). Returns its id. */
export async function postNotice(input: PostNoticeInput): Promise<ActionResult<{ id: string }>> {
  const parsed = postNoticeSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;
  const cut = isCutKind(v.kind);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("post_building_notice", {
    p_building_id: v.buildingId,
    p_kind: v.kind,
    p_title: cut ? null : (v.title ?? null),
    p_body: v.body ?? null,
    p_starts_at: cut ? dhakaMoment(v.startDate, v.startTime) : null,
    p_ends_at: cut ? dhakaMoment(v.endDate, v.endTime) : null,
    p_unit_ids: v.audience === "units" ? v.unitIds : null,
  });
  if (error || !data) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true, data: { id: data } };
}

/** The landlord side gives notice of a rent change, which also changes the rent from that month. Returns the notice's id. */
export async function postRentNotice(input: RentNoticeInput): Promise<ActionResult<{ id: string }>> {
  const parsed = rentNoticeSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("post_rent_notice", {
    p_tenancy_id: v.tenancyId,
    p_from_month: v.fromMonth,
    p_monthly_rent: v.rent,
    p_note: v.note ?? null,
  });
  if (error || !data) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true, data: { id: data } };
}

/** The landlord side takes a notice down (not a rent change). Tells nobody. */
export async function removeNotice(noticeId: string): Promise<ActionResult> {
  const parsed = noticeIdSchema.safeParse(noticeId);
  if (!parsed.success) return { ok: false, error: "generic" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_building_notice", { p_notice_id: parsed.data });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true };
}

/**
 * Opening a notice reads it: the landlord side sees it as read, and the
 * notifications about it are marked read. No revalidation: the bell updates
 * itself (Realtime and the read event).
 */
export async function markNoticeRead(noticeId: string): Promise<ActionResult> {
  const parsed = noticeIdSchema.safeParse(noticeId);
  if (!parsed.success) return { ok: false, error: "generic" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_notice_read", { p_notice_id: parsed.data });
  if (error) return { ok: false, error: dbErrorKey(error) };
  return { ok: true };
}

/**
 * A member of the building sends an emergency alert. Everyone in the building
 * is told at once. When the same kind is already open there, that alert is
 * returned instead (created false) and nobody is told again.
 */
export async function raiseAlert(input: RaiseAlertInput): Promise<ActionResult<{ id: string; created: boolean }>> {
  const parsed = raiseAlertSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("raise_building_alert", {
    p_building_id: v.buildingId,
    p_kind: v.kind,
    p_place: v.place ?? null,
    p_note: v.note ?? null,
  });
  const row = data?.[0];
  if (error || !row) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  if (row.created) sendNotificationEmailsLater();
  return { ok: true, data: { id: row.alert_id, created: row.created } };
}

/** The sender or the landlord side closes an alert (all clear or false alarm). Everyone is told. */
export async function closeAlert(input: CloseAlertInput): Promise<ActionResult> {
  const parsed = closeAlertSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_building_alert", {
    p_alert_id: v.alertId,
    p_close_kind: v.closeKind,
    p_note: v.note ?? null,
  });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true };
}

/** A member of an open alert marks themselves safe, or takes it back. Tells nobody. */
export async function setAlertSafe(alertId: string, safe: boolean): Promise<ActionResult> {
  const parsed = alertIdSchema.safeParse(alertId);
  if (!parsed.success) return { ok: false, error: "generic" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_alert_safe", { p_alert_id: parsed.data, p_safe: safe === true });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true };
}

/** Opening an alert's page reads its news (no revalidation, like the other mark actions). */
export async function markAlertNotificationsRead(alertId: string): Promise<ActionResult> {
  const parsed = alertIdSchema.safeParse(alertId);
  if (!parsed.success) return { ok: false, error: "generic" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_alert_notifications_read", { p_alert_id: parsed.data });
  if (error) return { ok: false, error: dbErrorKey(error) };
  return { ok: true };
}
