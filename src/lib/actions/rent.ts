"use server";

import { revalidatePath } from "next/cache";
import { sendNotificationEmailsLater } from "@/lib/email/deliver";
import { createClient } from "@/lib/supabase/server";
import {
  recordPaymentSchema,
  voidReceiptSchema,
  type RecordPaymentInput,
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
