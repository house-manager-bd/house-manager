import type { ChargeKind, RentPaymentRow, TenancyStatus } from "@/types/database";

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
// H4 adds to each month its bills and discounts (the month's total is rent +
// bills - discounts, never below zero), a new rent from a month on, and an
// agreed due day; the same rules as rent_month_due and rent_due_by.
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

/** H4: the agreed due day (day 1 to 28 of the same month or of the next month); null is the Act's rule. */
export type DueRule = { day: number; nextMonth: boolean } | null;

/** The day a month's rent is due by: the agreed day, otherwise the 15th of the next month. */
export function rentDueBy(month: string, rule: DueRule = null) {
  if (!rule) return `${addMonths(month, 1).slice(0, 7)}-15`;
  const base = rule.nextMonth ? addMonths(month, 1) : month;
  return `${base.slice(0, 7)}-${String(rule.day).padStart(2, "0")}`;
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

/** H4: a bill or discount line (removed lines are left out by the caller or skipped here). */
export type LedgerCharge = {
  id?: string;
  for_month: string;
  kind: ChargeKind;
  label: string | null;
  amount: number;
  removed_at?: string | null;
};

/** H4: a new monthly rent from a month on. */
export type LedgerRentChange = { from_month: string; monthly_rent: number };

/** H4: what the ledger needs besides the terms and the receipts. */
export type LedgerExtras = {
  charges: LedgerCharge[];
  changes: LedgerRentChange[];
  dueRule: DueRule;
};

const NO_EXTRAS: LedgerExtras = { charges: [], changes: [], dueRule: null };

/** The order bills are listed in (also on receipts). */
export const CHARGE_ORDER: ChargeKind[] = ["electricity", "gas", "water", "service_charge", "other", "discount"];

/** H4: the monthly rent for a month: the latest change from that month or before, otherwise the offer's rent. */
export function rentForMonth(baseRent: number, changes: LedgerRentChange[], month: string) {
  let best: LedgerRentChange | null = null;
  for (const c of changes) {
    if (c.from_month <= month && (!best || c.from_month > best.from_month)) best = c;
  }
  return best ? best.monthly_rent : baseRent;
}

/** paid: nothing left; part: some paid, some left; due: nothing paid yet; overdue: left after the due day. */
export type LedgerMonthState = "paid" | "part" | "due" | "overdue";

export type LedgerMonth = {
  month: string;
  /** H4: the month's rent (after any rent change). */
  rent: number;
  /** H4: the month's bills, and its discounts (a positive number taken off). */
  bills: number;
  discount: number;
  /** H4: the month's bill and discount lines, in CHARGE_ORDER. */
  lines: LedgerCharge[];
  /** The month's total: rent + bills - discount, never below zero. */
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

export function buildRentLedger(
  terms: LedgerTerms,
  payments: LedgerPayment[],
  today: string,
  extras: LedgerExtras = NO_EXTRAS,
): RentLedger {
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
  // H4: the bill lines of each month, in a fixed order.
  const linesByMonth = new Map<string, LedgerCharge[]>();
  for (const c of [...extras.charges].sort(
    (a, b) => CHARGE_ORDER.indexOf(a.kind) - CHARGE_ORDER.indexOf(b.kind),
  )) {
    if (c.removed_at) continue;
    const list = linesByMonth.get(c.for_month) ?? [];
    list.push(c);
    linesByMonth.set(c.for_month, list);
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
    const rent = rentForMonth(terms.monthly_rent, extras.changes, m);
    const lines = linesByMonth.get(m) ?? [];
    let bills = 0;
    let discount = 0;
    for (const l of lines) {
      if (l.kind === "discount") discount += l.amount;
      else bills += l.amount;
    }
    const due = Math.max(rent + bills - discount, 0);
    const left = Math.max(due - paid, 0);
    if (left > 0 && m <= lastRecordable) openMonths.push({ month: m, left });
    const counts = m <= last;
    // Later months show only once something has been paid or billed for them.
    if (!counts && paid === 0 && lines.length === 0) continue;
    const dueBy = rentDueBy(m, extras.dueRule);
    const state: LedgerMonthState =
      left === 0 ? "paid" : counts && today > dueBy ? "overdue" : paid > 0 ? "part" : "due";
    months.push({ month: m, rent, bills, discount, lines, due, paid, left, dueBy, state, ahead: !counts });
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

/**
 * H4: the months bills and payments can be written for, oldest first: from
 * the first month up to next month while the tenancy is active (or its first
 * month when it starts later), up to its last month once ended. The same
 * rule as rent_month_allowed and record_rent_payment.
 */
export function recordableMonths(terms: Pick<LedgerTerms, "start_date" | "status" | "ended_on">, today: string) {
  const first = monthOf(terms.start_date);
  const current = monthOf(today);
  const last =
    terms.status !== "active"
      ? terms.ended_on
        ? monthOf(terms.ended_on)
        : current
      : maxMonth(addMonths(current, 1), first);
  const months: string[] = [];
  for (let m = first; m <= last; m = addMonths(m, 1)) months.push(m);
  return months;
}

/** H4: one month's total (rent + bills - discounts, never below zero), as rent_month_due. */
export function monthTotalOf(baseRent: number, extras: LedgerExtras, month: string) {
  let total = rentForMonth(baseRent, extras.changes, month);
  for (const c of extras.charges) {
    if (c.removed_at || c.for_month !== month) continue;
    total += c.kind === "discount" ? -c.amount : c.amount;
  }
  return Math.max(total, 0);
}

/**
 * H4: the months a new rent can start from, oldest first: this month or
 * later (up to 12 months ahead), never the first month, and only after the
 * last month that has rent paid. The same rule as set_rent_change.
 */
export function rentChangeMonths(startDate: string, payments: LedgerPayment[], today: string) {
  const first = monthOf(startDate);
  let lastPaid = "";
  for (const p of payments) {
    if (!p.voided_at && p.kind === "rent" && p.for_month && p.for_month > lastPaid) lastPaid = p.for_month;
  }
  const current = monthOf(today);
  const months: string[] = [];
  for (let i = 0; i <= 12; i++) {
    const m = addMonths(current, i);
    if (m > first && (!lastPaid || m > lastPaid)) months.push(m);
  }
  return months;
}
