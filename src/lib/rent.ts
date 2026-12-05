import type { RentPaymentRow, TenancyStatus } from "@/types/database";

// H2: the rent ledger of one tenancy, worked out from its terms (the offer's
// rent and advance, the start date, the end date) and its receipts. The rules
// match record_rent_payment in the database:
// - every calendar month from the start date's month counts one month's rent
//   (up to this month while the tenancy is active, up to the last day's month
//   once it has ended);
// - rent can be recorded up to next month in advance (or, for a tenancy that
//   starts later, for its first month);
// - a month's rent is due by the 15th of the next month, the default in the
//   Premises Rent Control Act 1991 when no date was agreed (Section 18);
// - a voided receipt does not count.
// No zod and no Supabase client here, so any page can use it.

/** "2026-12-04" (or "2026-12") as the month "2026-12-01". */
export function monthOf(isoDate: string) {
  return `${isoDate.slice(0, 7)}-01`;
}

/** A month ("YYYY-MM-01") plus a number of months. */
export function addMonths(month: string, n: number) {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + n;
  const year = y + Math.floor(m / 12);
  const mon = ((m % 12) + 12) % 12;
  return `${year}-${String(mon + 1).padStart(2, "0")}-01`;
}

/** The day a month's rent is due by: the 15th of the next month. */
export function rentDueBy(month: string) {
  return `${addMonths(month, 1).slice(0, 7)}-15`;
}

/** "December 2026" or "ডিসেম্বর ২০২৬". */
export function formatMonth(month: string, locale: string) {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/** A receipt number as printed in a receipt book: 0007 or ০০০৭. */
export function formatReceiptNo(no: number, locale: string) {
  const text = String(no).padStart(4, "0");
  return locale === "bn" ? text.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]) : text;
}

export type LedgerTerms = {
  start_date: string;
  monthly_rent: number;
  advance_amount: number;
  status: TenancyStatus;
  ended_on: string | null;
};

export type LedgerPayment = Pick<RentPaymentRow, "kind" | "for_month" | "amount" | "voided_at">;

/** paid: nothing left; part: some paid, some left; due: nothing paid yet; overdue: left after the due day. */
export type LedgerMonthState = "paid" | "part" | "due" | "overdue";

export type LedgerMonth = {
  month: string;
  due: number;
  paid: number;
  left: number;
  dueBy: string;
  state: LedgerMonthState;
  /** A month after this one, paid in advance. */
  ahead: boolean;
};

export type RentLedger = {
  /** Newest first. */
  months: LedgerMonth[];
  /** Rent for the months up to this one (or up to the last month of an ended tenancy). */
  rentDue: number;
  rentPaid: number;
  rentLeft: number;
  /** The part of rentLeft that is past its due day. */
  overdue: number;
  /** Rent paid for later months. */
  paidAhead: number;
  advance: { agreed: number; paid: number; left: number };
  /** Months that rent can still be recorded for (with something left), oldest first. */
  openMonths: { month: string; left: number }[];
  /** The tenancy starts in a later month and nothing is due yet. */
  startsLater: boolean;
};

export function buildRentLedger(terms: LedgerTerms, payments: LedgerPayment[], today: string): RentLedger {
  const current = monthOf(today);
  const first = monthOf(terms.start_date);
  const ended = terms.status !== "active";
  // The last month that counts so far, and the last month rent can be recorded for.
  const last = ended ? (terms.ended_on ? monthOf(terms.ended_on) : current) : current;
  const lastRecordable = ended ? last : maxMonth(addMonths(current, 1), first);

  const paidByMonth = new Map<string, number>();
  let advancePaid = 0;
  let lastPaid = first;
  for (const p of payments) {
    if (p.voided_at) continue;
    if (p.kind === "advance") advancePaid += p.amount;
    else if (p.for_month) {
      paidByMonth.set(p.for_month, (paidByMonth.get(p.for_month) ?? 0) + p.amount);
      lastPaid = maxMonth(lastPaid, p.for_month);
    }
  }
  // A month paid in advance stays visible even after the tenancy has ended before it.
  const lastShown = maxMonth(lastRecordable, lastPaid);

  const months: LedgerMonth[] = [];
  const openMonths: { month: string; left: number }[] = [];
  let rentDue = 0;
  let rentPaid = 0;
  let rentLeft = 0;
  let overdue = 0;
  let paidAhead = 0;

  for (let m = first; m <= lastShown; m = addMonths(m, 1)) {
    const paid = paidByMonth.get(m) ?? 0;
    const due = terms.monthly_rent;
    const left = Math.max(due - paid, 0);
    if (left > 0 && m <= lastRecordable) openMonths.push({ month: m, left });
    const counts = m <= last;
    // Later months show only once something has been paid for them.
    if (!counts && paid === 0) continue;
    const dueBy = rentDueBy(m);
    const state: LedgerMonthState =
      left === 0 ? "paid" : counts && today > dueBy ? "overdue" : paid > 0 ? "part" : "due";
    months.push({ month: m, due, paid, left, dueBy, state, ahead: !counts });
    if (counts) {
      rentDue += due;
      rentPaid += paid;
      rentLeft += left;
      if (state === "overdue") overdue += left;
    } else {
      paidAhead += paid;
    }
  }
  months.reverse();

  return {
    months,
    rentDue,
    rentPaid,
    rentLeft,
    overdue,
    paidAhead,
    advance: {
      agreed: terms.advance_amount,
      paid: advancePaid,
      left: Math.max(terms.advance_amount - advancePaid, 0),
    },
    openMonths,
    startsLater: !ended && first > last,
  };
}

function maxMonth(a: string, b: string) {
  return a > b ? a : b;
}
