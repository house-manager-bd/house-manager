import type { AgreementRow, TenancyInfoRow, TenancyPapersRow } from "@/types/database";

// H5 helpers shared by the papers' pages and forms (no zod, no server code).

/**
 * The DMP division (বিভাগ) of the thanas House Manager covers. Every thana in
 * the location list belongs to the DMP Mirpur Division (supabase/migrations,
 * F2 locations). A thana missing here prints a blank line.
 */
const DMP_DIVISION_BY_THANA: Record<number, "mirpur"> = {
  1001: "mirpur",
  1002: "mirpur",
  1003: "mirpur",
  1004: "mirpur",
  1005: "mirpur",
  1006: "mirpur",
  1007: "mirpur",
};

export function dmpDivision(thanaId: number | null | undefined): "mirpur" | null {
  return thanaId ? (DMP_DIVISION_BY_THANA[thanaId] ?? null) : null;
}

/** The agreement's last day: the start date plus the term, less one day (YYYY-MM-DD). */
export function agreementEndDate(startDate: string, months: number) {
  const [y, m, d] = startDate.split("-").map(Number);
  // The day before day d of the month `months` later; when that month is
  // shorter (31 January plus a month), its last day.
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const days = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  if (d > days) {
    target.setUTCDate(days);
  } else {
    target.setUTCDate(d);
    target.setUTCDate(target.getUTCDate() - 1);
  }
  return target.toISOString().slice(0, 10);
}

/**
 * The agreement's first party (বাড়িওয়ালা): the owner named on a caretaker's
 * ad, otherwise the ad's poster (owner or subletting tenant), as on H2's
 * receipts.
 */
export function firstPartyName(info: Pick<TenancyInfoRow, "landlord_name">, papers: TenancyPapersRow) {
  if (!papers.first_party_is_poster) return papers.ad_owner_name?.trim() || null;
  return info.landlord_name?.trim() || null;
}

/** The terms a new agreement form starts with: what the ad said about bills, and a year. */
export function defaultAgreementTerms(papers: TenancyPapersRow): Omit<AgreementRow, "tenancy_id" | "created_at" | "updated_at"> {
  const service = papers.ad_service_charge ?? 0;
  return {
    term_months: 12,
    rent_notice_days: null,
    end_notice_days: null,
    advance_return_days: null,
    electricity_by: papers.ad_electricity === "included" ? "landlord" : "tenant",
    electricity_meter: null,
    gas_by: papers.ad_gas === "included" ? "landlord" : papers.ad_gas === "tenant_pays" ? "tenant" : "none",
    water_by: papers.ad_water === "included" ? "landlord" : "tenant",
    service_by: service > 0 ? "tenant" : "none",
    service_amount: service > 0 ? service : null,
    furnishings: null,
    extra_terms: null,
  };
}

/** True when a saved row was changed after it was first saved (more than a minute later). */
export function wasChanged(row: { created_at: string; updated_at: string }) {
  return Date.parse(row.updated_at) - Date.parse(row.created_at) > 60_000;
}
