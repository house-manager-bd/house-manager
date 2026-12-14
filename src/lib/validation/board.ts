import { z } from "zod";
import {
  ALERT_CLOSE_KINDS,
  ALERT_KINDS,
  ALERT_NOTE_MAX,
  ALERT_NOTE_MIN,
  ALERT_PLACE_MAX,
  ALERT_PLACE_MIN,
  BUILDING_NOTICE_KINDS,
  CUT_AHEAD_DAYS,
  CUT_MAX_HOURS,
  CUT_PAST_HOURS,
  NOTICE_BODY_MAX,
  NOTICE_BODY_MIN,
  NOTICE_NOTE_MAX,
  NOTICE_NOTE_MIN,
  NOTICE_TITLE_MAX,
  NOTICE_TITLE_MIN,
  dhakaMoment,
} from "@/lib/board";
import { optionalText, requiredInt } from "./common";
import { tenancyIdSchema } from "./tenancy";

// H6 notice board and emergency alerts. The database functions repeat every
// check (and that the caller belongs to the building, the limits and the
// rent rules).

export const buildingIdSchema = z.uuid("generic");
export const noticeIdSchema = z.uuid("generic");
export const alertIdSchema = z.uuid("generic");

const HOUR = 3_600_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** An optional text of min to max characters; empty becomes null. */
function optionalBetween(min: number, max: number) {
  return z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().trim().min(min, "textTooShort").max(max, "textTooLong").nullable().optional(),
  );
}

export const postNoticeSchema = z
  .object({
    buildingId: buildingIdSchema,
    kind: z.enum(BUILDING_NOTICE_KINDS, { error: "choiceRequired" }),
    title: optionalText(NOTICE_TITLE_MAX),
    body: optionalText(NOTICE_BODY_MAX),
    startDate: z.string().optional().default(""),
    startTime: z.string().optional().default(""),
    endDate: z.string().optional().default(""),
    endTime: z.string().optional().default(""),
    audience: z.enum(["building", "units"], { error: "choiceRequired" }),
    unitIds: z.array(z.uuid("generic")).max(300, "generic").default([]),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "general") {
      if (!v.title) ctx.addIssue({ code: "custom", path: ["title"], message: "required" });
      else if (v.title.length < NOTICE_TITLE_MIN) ctx.addIssue({ code: "custom", path: ["title"], message: "textTooShort" });
      if (!v.body) ctx.addIssue({ code: "custom", path: ["body"], message: "required" });
      else if (v.body.length < NOTICE_BODY_MIN) ctx.addIssue({ code: "custom", path: ["body"], message: "textTooShort" });
    } else {
      if (v.body && v.body.length < NOTICE_NOTE_MIN) ctx.addIssue({ code: "custom", path: ["body"], message: "textTooShort" });
      if (v.body && v.body.length > NOTICE_NOTE_MAX) ctx.addIssue({ code: "custom", path: ["body"], message: "textTooLong" });
      const startOk = DATE.test(v.startDate) && TIME.test(v.startTime);
      const endOk = DATE.test(v.endDate) && TIME.test(v.endTime);
      if (!startOk) ctx.addIssue({ code: "custom", path: ["startDate"], message: "required" });
      if (!endOk) ctx.addIssue({ code: "custom", path: ["endDate"], message: "required" });
      if (startOk && endOk) {
        const start = new Date(dhakaMoment(v.startDate, v.startTime)).getTime();
        const end = new Date(dhakaMoment(v.endDate, v.endTime)).getTime();
        const now = Date.now();
        if (Number.isNaN(start) || Number.isNaN(end) || end <= start || end - start > CUT_MAX_HOURS * HOUR) {
          ctx.addIssue({ code: "custom", path: ["endDate"], message: "noticeTimeInvalid" });
        } else if (end <= now) {
          ctx.addIssue({ code: "custom", path: ["endDate"], message: "noticeTimeOver" });
        } else if (start < now - CUT_PAST_HOURS * HOUR || start > now + CUT_AHEAD_DAYS * 24 * HOUR) {
          ctx.addIssue({ code: "custom", path: ["startDate"], message: "noticeTimeInvalid" });
        }
      }
    }
    if (v.audience === "units" && v.unitIds.length === 0) {
      ctx.addIssue({ code: "custom", path: ["unitIds"], message: "noticeUnitsRequired" });
    }
  });

export type PostNoticeInput = z.input<typeof postNoticeSchema>;

export const rentNoticeSchema = z.object({
  tenancyId: tenancyIdSchema,
  fromMonth: z.string().regex(/^\d{4}-\d{2}-01$/, "monthInvalid"),
  rent: requiredInt(500, 10_000_000),
  note: optionalBetween(NOTICE_NOTE_MIN, NOTICE_NOTE_MAX),
});

export type RentNoticeInput = z.input<typeof rentNoticeSchema>;

export const raiseAlertSchema = z.object({
  buildingId: buildingIdSchema,
  kind: z.enum(ALERT_KINDS, { error: "choiceRequired" }),
  place: optionalBetween(ALERT_PLACE_MIN, ALERT_PLACE_MAX),
  note: optionalBetween(ALERT_NOTE_MIN, ALERT_NOTE_MAX),
});

export type RaiseAlertInput = z.input<typeof raiseAlertSchema>;

export const closeAlertSchema = z.object({
  alertId: alertIdSchema,
  closeKind: z.enum(ALERT_CLOSE_KINDS, { error: "choiceRequired" }),
  note: optionalBetween(ALERT_NOTE_MIN, ALERT_NOTE_MAX),
});

export type CloseAlertInput = z.input<typeof closeAlertSchema>;
