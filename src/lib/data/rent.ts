import "server-only";
import { createClient } from "@/lib/supabase/server";
import { receiptIdSchema } from "@/lib/validation/rent";
import { tenancyIdSchema } from "@/lib/validation/tenancy";
import type { RentPaymentRow, RentReceiptInfoRow } from "@/types/database";

// H2 loaders. The read functions decide who sees what: the tenancy's tenant
// and its landlord side (the ad's poster and the building's managers) read
// its receipts; nobody else gets a row, admins included.

/** Every receipt of one tenancy, newest first (voided ones too). */
export async function getTenancyRentPayments(tenancyId: string): Promise<RentPaymentRow[]> {
  if (!tenancyIdSchema.safeParse(tenancyId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("tenancy_rent_payments", { p_tenancy_id: tenancyId });
  return data ?? [];
}

/** One receipt's page; null when the caller is neither side of its tenancy. */
export async function getRentReceiptInfo(receiptId: string): Promise<RentReceiptInfoRow | null> {
  if (!receiptIdSchema.safeParse(receiptId).success) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("rent_receipt_info", { p_receipt_id: receiptId });
  return data?.[0] ?? null;
}
