import { dhakaDay, formatTime, formatVisitDay } from "@/lib/format";
import { addMonths, monthOf } from "@/lib/rent";
import type { AlertCloseKind, AlertKind, NoticeKind } from "@/types/database";

// H6 notice board and emergency alerts: the rules the forms, pages and the
// server share, without zod (the pages that only show notices stay light).
// The database functions repeat every check.

/** Notices a landlord posts to the building or chosen units. */
export const BUILDING_NOTICE_KINDS = ["general", "water_off", "power_off", "gas_off"] as const satisfies readonly Exclude<
  NoticeKind,
  "rent_change"
>[];
/** Every kind on the form, the rent change last. */
export const NOTICE_FORM_KINDS = [...BUILDING_NOTICE_KINDS, "rent_change"] as const satisfies readonly NoticeKind[];
/** Notices with a from and to time. */
export const CUT_KINDS = ["water_off", "power_off", "gas_off"] as const satisfies readonly NoticeKind[];

export const ALERT_KINDS = [
  "fire",
  "gas_leak",
  "electrical",
  "flooding",
  "break_in",
  "medical",
  "lift_stuck",
  "other",
] as const satisfies readonly AlertKind[];
export const ALERT_CLOSE_KINDS = ["all_clear", "false_alarm"] as const satisfies readonly AlertCloseKind[];

export const NOTICE_TITLE_MIN = 3;
export const NOTICE_TITLE_MAX = 100;
export const NOTICE_BODY_MIN = 10;
export const NOTICE_BODY_MAX = 2000;
/** A cut's or a rent change's optional note. */
export const NOTICE_NOTE_MIN = 2;
export const NOTICE_NOTE_MAX = 1000;
/** A cut lasts at most this long. */
export const CUT_MAX_HOURS = 72;
/** A cut may be posted while it is going on, if it started at most this long ago. */
export const CUT_PAST_HOURS = 12;
export const CUT_AHEAD_DAYS = 60;
export const ALERT_PLACE_MIN = 2;
export const ALERT_PLACE_MAX = 100;
export const ALERT_NOTE_MIN = 2;
export const ALERT_NOTE_MAX = 300;
/** The National Emergency Service (police, fire service and ambulance), toll free. */
export const EMERGENCY_NUMBER = "999";

export function isCutKind(kind: NoticeKind): kind is (typeof CUT_KINDS)[number] {
  return (CUT_KINDS as readonly string[]).includes(kind);
}

/** A Dhaka date and time ("2026-12-20", "10:30") as a moment with Dhaka's offset. */
export function dhakaMoment(date: string, time: string) {
  return `${date}T${time}:00+06:00`;
}

/** Whether a cut is coming, going on, or over. */
export function cutPhase(startsAt: string, endsAt: string, now = new Date()): "upcoming" | "now" | "over" {
  const t = now.getTime();
  if (t < new Date(startsAt).getTime()) return "upcoming";
  if (t < new Date(endsAt).getTime()) return "now";
  return "over";
}

/** YYYY-MM-DD plus a number of days. */
export function addDays(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from one date (YYYY-MM-DD) to another. */
export function daysBetween(from: string, to: string) {
  const a = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)));
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}

/**
 * The months a rent change notice can start from: next month up to 12
 * months ahead, after the tenancy's first month and after the last month
 * with rent paid (the same rules as post_rent_notice).
 */
export function rentNoticeMonths(t: { start_month: string; last_paid_month: string | null }, today: string) {
  const current = monthOf(today);
  const months: string[] = [];
  for (let i = 1; i <= 12; i++) {
    const m = addMonths(current, i);
    if (m <= t.start_month) continue;
    if (t.last_paid_month && m <= t.last_paid_month) continue;
    months.push(m);
  }
  return months;
}

/**
 * The values a cut's period needs in a sentence: its first day and time, its
 * last day and time, and whether it ends on the same Dhaka day (messages
 * pick the wording with {sameDay, select, yes {...} other {...}}).
 */
export function periodValues(startsAt: string, endsAt: string, locale: string) {
  return {
    day: formatVisitDay(startsAt, locale),
    from: formatTime(startsAt, locale),
    endDay: formatVisitDay(endsAt, locale),
    to: formatTime(endsAt, locale),
    sameDay: dhakaDay(startsAt) === dhakaDay(endsAt) ? "yes" : "no",
  };
}
