import { z } from "zod";
import { normalizeBdPhone, toAsciiDigits } from "@/lib/phone";
import { optionalInt, requiredInt, requiredText } from "./common";
import { ADDRESS_MAX, ADDRESS_MIN, NID_PATTERN, normalizeNid } from "./offer";
import { dhakaToday } from "./request";

// H5: the DMP tenant form and the rental agreement. The database functions
// (save_dmp_form, save_tenancy_agreement, save_landlord_details) repeat every
// check. Error messages are keys under "Errors" in messages/*.json.

export const MARITAL_STATUSES = ["single", "married", "widowed", "divorced"] as const;
export const RELIGIONS = ["islam", "hinduism", "buddhism", "christianity", "other"] as const;
export const PAYERS = ["tenant", "landlord"] as const;
export const PAYERS_OR_NONE = ["tenant", "landlord", "none"] as const;

export const NAME_MIN = 2;
export const NAME_MAX = 80;
export const RELATION_MAX = 40;
export const EDUCATION_MAX = 80;
export const OCCUPATION_MAX = 80;
export const WORKPLACE_MAX = 200;
export const EMAIL_MAX = 120;
export const SHORT_ADDRESS_MIN = 5;
export const SHORT_ADDRESS_MAX = 200;
export const REASON_MAX = 200;
/** The DMP form has 3 rows for members; the app keeps up to 15 and prints them all. */
export const MEMBERS_MAX = 15;
export const MEMBER_AGE_MAX = 120;
/** The tenant is at least 15 years old (a student in a mess). */
export const MIN_AGE_YEARS = 15;

export const TERM_MAX_MONTHS = 60;
/** Over a year, an agreement may need registration (template, developer notes). */
export const TERM_REGISTRATION_MONTHS = 12;
export const NOTICE_DAYS_MAX = 365;
export const METER_MAX = 30;
export const SERVICE_MAX = 1_000_000;
export const FURNISHINGS_MAX = 500;
export const EXTRA_TERMS_MAX = 1000;

/** Optional trimmed text with a minimum length when filled in. Empty becomes null. */
function optionalRange(min: number, max: number) {
  return z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v ?? null),
    z.string().trim().min(min, "textTooShort").max(max, "textTooLong").nullable(),
  );
}

/** A Bangladeshi mobile number or nothing; stored as +8801XXXXXXXXX. */
const optionalMobile = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v ?? null),
  z
    .string()
    .trim()
    .refine((v) => normalizeBdPhone(v) !== null, "phoneInvalid")
    .transform((v) => normalizeBdPhone(v)!)
    .nullable(),
);

const requiredMobile = z
  .string()
  .trim()
  .min(1, "required")
  .refine((v) => normalizeBdPhone(v) !== null, "phoneInvalid")
  .transform((v) => normalizeBdPhone(v)!);

/** YYYY-MM-DD, typed with English or Bangla digits. */
const isoDate = z.preprocess(
  (v) => (typeof v === "string" ? toAsciiDigits(v.trim()) : v),
  z.string().min(1, "required").regex(/^\d{4}-\d{2}-\d{2}$/, "dateInvalid"),
);

/** The latest birth date allowed today (Dhaka): at least 15 years ago. */
export function latestBirthDate(today = dhakaToday()) {
  const [y, m, d] = today.split("-").map(Number);
  // 29 February becomes 28 February in a year that has none.
  const last = new Date(Date.UTC(y - MIN_AGE_YEARS, m - 1, 1));
  const days = new Date(Date.UTC(y - MIN_AGE_YEARS, m, 0)).getUTCDate();
  last.setUTCDate(Math.min(d, days));
  return last.toISOString().slice(0, 10);
}

function realDate(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

const memberSchema = z.object({
  name: requiredText(NAME_MIN, NAME_MAX),
  age: requiredInt(0, MEMBER_AGE_MAX),
  occupation: optionalRange(NAME_MIN, OCCUPATION_MAX),
  phone: optionalMobile,
});

/** What the tenant fills in (H5). Everything the app already knows is left out. */
export const dmpFormSchema = z
  .object({
    tenancyId: z.uuid("generic"),
    fatherName: requiredText(NAME_MIN, NAME_MAX),
    birthDate: isoDate,
    maritalStatus: z.enum(MARITAL_STATUSES, { error: "choiceRequired" }),
    religion: z.preprocess((v) => (v === "" ? null : v ?? null), z.enum(RELIGIONS, { error: "choiceRequired" }).nullable()),
    education: optionalRange(NAME_MIN, EDUCATION_MAX),
    occupation: requiredText(NAME_MIN, OCCUPATION_MAX),
    workplace: optionalRange(NAME_MIN, WORKPLACE_MAX),
    email: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? null : v ?? null),
      z.string().trim().toLowerCase().max(EMAIL_MAX, "textTooLong").pipe(z.email("emailInvalid")).nullable(),
    ),
    emergencyName: requiredText(NAME_MIN, NAME_MAX),
    emergencyRelation: requiredText(NAME_MIN, RELATION_MAX),
    emergencyPhone: requiredMobile,
    emergencyAddress: requiredText(SHORT_ADDRESS_MIN, SHORT_ADDRESS_MAX),
    members: z.array(memberSchema).max(MEMBERS_MAX, "membersTooMany"),
    workerName: optionalRange(NAME_MIN, NAME_MAX),
    workerPhone: optionalMobile,
    workerAddress: optionalRange(SHORT_ADDRESS_MIN, SHORT_ADDRESS_MAX),
    driverName: optionalRange(NAME_MIN, NAME_MAX),
    driverPhone: optionalMobile,
    driverAddress: optionalRange(SHORT_ADDRESS_MIN, SHORT_ADDRESS_MAX),
    prevLandlordName: optionalRange(NAME_MIN, NAME_MAX),
    prevLandlordPhone: optionalMobile,
    prevAddress: optionalRange(SHORT_ADDRESS_MIN, SHORT_ADDRESS_MAX),
    leaveReason: optionalRange(NAME_MIN, REASON_MAX),
  })
  .superRefine((v, ctx) => {
    if (!realDate(v.birthDate) || v.birthDate < "1900-01-01" || v.birthDate > latestBirthDate()) {
      ctx.addIssue({ code: "custom", path: ["birthDate"], message: "birthDateInvalid" });
    }
    if (!v.workerName && (v.workerPhone || v.workerAddress)) {
      ctx.addIssue({ code: "custom", path: ["workerName"], message: "required" });
    }
    if (!v.driverName && (v.driverPhone || v.driverAddress)) {
      ctx.addIssue({ code: "custom", path: ["driverName"], message: "required" });
    }
  });

export type DmpFormInput = z.input<typeof dmpFormSchema>;

/** The first party's own details, saved once per member (NID encrypted by the server). */
export const landlordDetailsSchema = z.object({
  fatherName: requiredText(NAME_MIN, NAME_MAX),
  address: requiredText(ADDRESS_MIN, ADDRESS_MAX),
  /** Empty keeps the NID saved before (or leaves it blank on the agreement). */
  nid: z.preprocess(
    (v) => (typeof v === "string" ? normalizeNid(v) : v ?? ""),
    z.string().refine((v) => v === "" || NID_PATTERN.test(v), "nidInvalid"),
  ),
});

/** What the landlord side types for the agreement (H5); the rest comes from the tenancy. */
export const agreementSchema = z
  .object({
    tenancyId: z.uuid("generic"),
    termMonths: requiredInt(1, TERM_MAX_MONTHS),
    rentNoticeDays: optionalInt(1, NOTICE_DAYS_MAX),
    endNoticeDays: optionalInt(1, NOTICE_DAYS_MAX),
    advanceReturnDays: optionalInt(1, NOTICE_DAYS_MAX),
    electricityBy: z.enum(PAYERS, { error: "choiceRequired" }),
    electricityMeter: optionalRange(1, METER_MAX),
    gasBy: z.enum(PAYERS_OR_NONE, { error: "choiceRequired" }),
    waterBy: z.enum(PAYERS, { error: "choiceRequired" }),
    serviceBy: z.enum(PAYERS_OR_NONE, { error: "choiceRequired" }),
    serviceAmount: optionalInt(1, SERVICE_MAX),
    furnishings: optionalRange(NAME_MIN, FURNISHINGS_MAX),
    extraTerms: optionalRange(NAME_MIN, EXTRA_TERMS_MAX),
    /** Only when the member is the agreement's first party (they posted the ad as owner or subletting tenant). */
    own: landlordDetailsSchema.nullable().optional(),
  })
  .transform((v) => (v.serviceBy === "none" ? { ...v, serviceAmount: null } : v));

export type AgreementInput = z.input<typeof agreementSchema>;
