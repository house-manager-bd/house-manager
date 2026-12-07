import "server-only";
import { createClient } from "@/lib/supabase/server";
import { receiptIdSchema } from "@/lib/validation/rent";
import { tenancyIdSchema } from "@/lib/validation/tenancy";
import type { DueRule, LedgerExtras } from "@/lib/rent";
import type {
  ElectricityBilling,
  GasBilling,
  ManagedRentBuildingRow,
  ReceiptBreakdown,
  RentChargeRow,
  RentPaymentRow,
  RentPaymentTableRow,
  RentReceiptInfoRow,
  WaterBilling,
} from "@/types/database";

// H2 loaders. The read functions decide who sees what: the tenancy's tenant
// and its landlord side (the ad's poster and the building's managers) read
// its receipts; nobody else gets a row, admins included.

/**
 * Every receipt of one tenancy, newest first (voided ones too). Since H4 read
 * from the table itself (the same rule as tenancy_rent_payments: the two
 * sides only), so each row also says whether it covered bills.
 */
export async function getTenancyRentPayments(tenancyId: string): Promise<RentPaymentRow[]> {
  if (!tenancyIdSchema.safeParse(tenancyId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("rent_payments")
    .select(
      "id, receipt_no, kind, for_month, amount, paid_on, method, reference, received_by_name, created_at, voided_at, void_reason, month_lines",
    )
    .eq("tenancy_id", tenancyId)
    .order("created_at", { ascending: false })
    .order("receipt_no", { ascending: false })
    .limit(1000);
  return data ?? [];
}

/**
 * One receipt's page; null when the caller is neither side of its tenancy.
 * Since H4 with what the receipt covered (the month's lines and total),
 * read from the receipt's own row (the same two sides may read it).
 */
export async function getRentReceiptInfo(receiptId: string): Promise<(RentReceiptInfoRow & ReceiptBreakdown) | null> {
  if (!receiptIdSchema.safeParse(receiptId).success) return null;
  const supabase = await createClient();
  const [{ data }, { data: breakdown }] = await Promise.all([
    supabase.rpc("rent_receipt_info", { p_receipt_id: receiptId }),
    supabase.from("rent_payments").select("month_total, paid_before, month_lines").eq("id", receiptId).maybeSingle(),
  ]);
  const info = data?.[0];
  if (!info) return null;
  return {
    ...info,
    month_total: breakdown?.month_total ?? null,
    paid_before: breakdown?.paid_before ?? null,
    month_lines: breakdown?.month_lines ?? null,
  };
}

/** H4: the agreed due day as the ledger reads it. */
export function dueRuleOf(row: { due_day: number; next_month: boolean } | null | undefined): DueRule {
  return row ? { day: row.due_day, nextMonth: row.next_month } : null;
}

export type TenancyRentExtras = LedgerExtras & {
  /** Every line, removed ones too (the list shows only the others). */
  allCharges: RentChargeRow[];
};

/** H4: one tenancy's bills, rent changes and due day (read through RLS: the two sides only). */
export async function getTenancyRentExtras(tenancyId: string): Promise<TenancyRentExtras> {
  const empty: TenancyRentExtras = { charges: [], allCharges: [], changes: [], dueRule: null };
  if (!tenancyIdSchema.safeParse(tenancyId).success) return empty;
  const supabase = await createClient();
  const [{ data: charges }, { data: changes }, { data: due }] = await Promise.all([
    supabase
      .from("rent_charges")
      .select("*")
      .eq("tenancy_id", tenancyId)
      .order("for_month", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(1000),
    supabase.from("rent_changes").select("*").eq("tenancy_id", tenancyId).order("from_month").limit(200),
    supabase.from("rent_due_days").select("*").eq("tenancy_id", tenancyId).maybeSingle(),
  ]);
  const all = charges ?? [];
  return {
    allCharges: all,
    charges: all.filter((c) => !c.removed_at),
    changes: changes ?? [],
    dueRule: dueRuleOf(due),
  };
}

/** H4: what the ad said about bills, as hints for the landlord's bill form. */
export type AdBillingHints = {
  service_charge: number | null;
  electricity: ElectricityBilling | null;
  water: WaterBilling | null;
  gas_bill: GasBilling | null;
};

export async function getAdBillingHints(listingId: string): Promise<AdBillingHints | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select("service_charge, electricity, water, gas_bill")
    .eq("id", listingId)
    .maybeSingle();
  return data ?? null;
}

export type CollectionData = {
  buildings: ManagedRentBuildingRow[];
  payments: Pick<RentPaymentTableRow, "tenancy_id" | "kind" | "for_month" | "amount" | "paid_on" | "voided_at">[];
  charges: RentChargeRow[];
  changes: { tenancy_id: string; from_month: string; monthly_rent: number }[];
  dueDays: { tenancy_id: string; due_day: number; next_month: boolean }[];
};

/**
 * H4: everything the collection page needs besides managed_tenancies():
 * the member's buildings with unit counts, and the receipts, bills, rent
 * changes and due days of the tenancies the member can read (RLS; the page
 * keeps only the ones it manages).
 */
export async function getCollectionData(): Promise<CollectionData> {
  const supabase = await createClient();
  const [buildings, payments, charges, changes, dueDays] = await Promise.all([
    supabase.rpc("managed_rent_buildings"),
    supabase
      .from("rent_payments")
      .select("tenancy_id, kind, for_month, amount, paid_on, voided_at")
      .is("voided_at", null)
      .limit(20000),
    supabase.from("rent_charges").select("*").is("removed_at", null).limit(20000),
    supabase.from("rent_changes").select("tenancy_id, from_month, monthly_rent").limit(5000),
    supabase.from("rent_due_days").select("tenancy_id, due_day, next_month").limit(5000),
  ]);
  return {
    buildings: buildings.data ?? [],
    payments: payments.data ?? [],
    charges: charges.data ?? [],
    changes: changes.data ?? [],
    dueDays: dueDays.data ?? [],
  };
}
