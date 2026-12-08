"use server";

import { revalidatePath } from "next/cache";
import { sendNotificationEmailsLater } from "@/lib/email/deliver";
import { createClient } from "@/lib/supabase/server";
import {
  addChargesSchema,
  chargeIdSchema,
  dueDaySchema,
  recordPaymentSchema,
  rentChangeSchema,
  voidReceiptSchema,
  type AddChargesInput,
  type DueDayInput,
  type RecordPaymentInput,
  type RentChangeInput,
  type VoidReceiptInput,
} from "@/lib/validation/rent";
import { dbErrorKey, fromZodError, type ActionResult } from "./result";

// H2 rent ledger and receipts. The actions check the input with the shared
// schemas; the database functions check the caller, the tenancy, the month
// and what is still due again.

/**
 * The landlord side records a rent or advance payment. It becomes a receipt
 * with the building's next number, and the tenant is told in the app and by
 * email. Returns the receipt's id, so the form can open it.
 */
export async function recordRentPayment(input: RecordPaymentInput): Promise<ActionResult<{ receiptId: string }>> {
  const parsed = recordPaymentSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_rent_payment", {
    p_tenancy_id: v.tenancyId,
    p_kind: v.kind,
    p_for_month: v.kind === "rent" ? (v.month ?? null) : null,
    p_amount: v.amount,
    p_paid_on: v.paidOn,
    p_method: v.method,
    p_reference: v.reference ?? null,
  });
  if (error || !data) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true, data: { receiptId: data } };
}

/**
 * The landlord side voids a wrong receipt with a reason. The receipt stays,
 * marked void, and its amount no longer counts. The tenant is told.
 */
export async function voidRentReceipt(input: VoidReceiptInput): Promise<ActionResult> {
  const parsed = voidReceiptSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("void_rent_receipt", {
    p_receipt_id: v.receiptId,
    p_reason: v.reason,
  });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true };
}

// H4 bills and dues. The tenant is told about each change in the app and by
// email (rent_dues_changed), so every action sends the waiting emails.

/** The landlord side adds bills (and discounts) to one month. Returns how many lines were added. */
export async function addRentCharges(input: AddChargesInput): Promise<ActionResult<{ count: number }>> {
  const parsed = addChargesSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_rent_charges", {
    p_tenancy_id: v.tenancyId,
    p_for_month: v.month,
    p_lines: v.lines.map((l) => ({ kind: l.kind, label: l.label ?? null, amount: l.amount })),
  });
  if (error || typeof data !== "number") return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true, data: { count: data } };
}

/** The landlord side removes a wrong bill or discount (it is kept as removed). */
export async function removeRentCharge(chargeId: string): Promise<ActionResult> {
  if (!chargeIdSchema.safeParse(chargeId).success) return { ok: false, error: "generic" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_rent_charge", { p_charge_id: chargeId });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true };
}

/** The landlord side sets a new monthly rent from a month on. */
export async function setRentChange(input: RentChangeInput): Promise<ActionResult> {
  const parsed = rentChangeSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_rent_change", {
    p_tenancy_id: v.tenancyId,
    p_from_month: v.fromMonth,
    p_monthly_rent: v.monthlyRent,
  });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true };
}

/** The landlord side records the agreed due day (or goes back to the Act's 15th of the next month). */
export async function setRentDueDay(input: DueDayInput): Promise<ActionResult> {
  const parsed = dueDaySchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_rent_due_day", {
    p_tenancy_id: v.tenancyId,
    p_due_day: v.dueDay,
    p_next_month: v.dueDay === null ? null : v.nextMonth,
  });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true };
}
