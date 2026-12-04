import { z } from "zod";
import { optionalText } from "./common";
import { dhakaToday } from "./request";

// H1 tenancy pages. The database function end_tenancy repeats every check.

/** Why a tenancy ended (the same codes as tenancies_end_check). */
export const TENANCY_END_REASONS = [
  "moved_out",
  "agreement_ended",
  "mutual",
  "unpaid_rent",
  "owner_needs",
  "rule_breach",
  "never_moved_in",
  "other",
] as const;

export const END_NOTE_MAX = 500;

export const tenancyIdSchema = z.uuid("generic");

/**
 * The earliest end date: the day the tenancy was confirmed (Dhaka) or its
 * start date, whichever is earlier. The latest is today.
 */
export function earliestEndDate(startDate: string, createdAt: string) {
  const confirmed = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date(createdAt));
  return startDate < confirmed ? startDate : confirmed;
}

export const endTenancySchema = z
  .object({
    tenancyId: tenancyIdSchema,
    endedOn: z.string().min(1, "required").regex(/^\d{4}-\d{2}-\d{2}$/, "dateInvalid"),
    reason: z.enum(TENANCY_END_REASONS, { error: "choiceRequired" }),
    note: optionalText(END_NOTE_MAX),
  })
  .superRefine((v, ctx) => {
    if (v.endedOn > dhakaToday()) {
      ctx.addIssue({ code: "custom", path: ["endedOn"], message: "endDateInvalid" });
    }
    if (v.reason === "other" && (!v.note || v.note.length < 3)) {
      ctx.addIssue({ code: "custom", path: ["note"], message: "detailsRequired" });
    }
  });

export type EndTenancyInput = z.input<typeof endTenancySchema>;
