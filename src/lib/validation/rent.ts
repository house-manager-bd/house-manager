import { z } from "zod";
import type { ChargeKind, PaymentKind, PaymentMethod } from "@/types/database";
import { optionalText, requiredInt } from "./common";
import { dhakaToday } from "./request";
import { tenancyIdSchema } from "./tenancy";

// H2 rent ledger and receipts. The database functions record_rent_payment
// and void_rent_receipt repeat every check (and check the remaining due).

/** How a payment was made (the same codes as rent_payments.method). */
export const PAYMENT_METHODS = ["cash", "bkash", "nagad", "rocket", "bank", "other"] as const satisfies readonly PaymentMethod[];

/** Rent for a month, or the advance agreed in the offer. */
export const PAYMENT_KINDS = ["rent", "advance"] as const satisfies readonly PaymentKind[];

export const REFERENCE_MAX = 40;
export const VOID_REASON_MIN = 3;
export const VOID_REASON_MAX = 300;
export const AMOUNT_MAX = 10_000_000;

export const receiptIdSchema = z.uuid("generic");

const isoDate = z.string().min(1, "required").regex(/^\d{4}-\d{2}-\d{2}$/, "dateInvalid");

export const recordPaymentSchema = z
  .object({
    tenancyId: tenancyIdSchema,
    kind: z.enum(PAYMENT_KINDS, { error: "choiceRequired" }),
    /** YYYY-MM-01 for rent; ignored for the advance. */
    month: z.string().nullable().optional(),
    amount: requiredInt(1, AMOUNT_MAX),
    paidOn: isoDate,
    method: z.enum(PAYMENT_METHODS, { error: "paymentMethodRequired" }),
    reference: optionalText(REFERENCE_MAX),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "rent" && !(v.month && /^\d{4}-\d{2}-01$/.test(v.month))) {
      ctx.addIssue({ code: "custom", path: ["month"], message: "monthInvalid" });
    }
    if (v.paidOn > dhakaToday()) {
      ctx.addIssue({ code: "custom", path: ["paidOn"], message: "paidDateInvalid" });
    }
  });

export type RecordPaymentInput = z.input<typeof recordPaymentSchema>;

export const voidReceiptSchema = z.object({
  receiptId: receiptIdSchema,
  reason: z
    .string()
    .trim()
    .min(VOID_REASON_MIN, "voidReasonRequired")
    .max(VOID_REASON_MAX, "textTooLong"),
});

export type VoidReceiptInput = z.input<typeof voidReceiptSchema>;

// H4 bills and dues. The database functions add_rent_charges,
// remove_rent_charge, set_rent_change and set_rent_due_day repeat every
// check (and that a month never ends up below what has been paid).

/** Bills next to the rent, and a discount taken off the month (the same codes as rent_charges.kind). */
export const CHARGE_KINDS = ["electricity", "gas", "water", "service_charge", "other", "discount"] as const satisfies readonly ChargeKind[];
/** Kinds whose line needs a typed name. */
export const LABELLED_CHARGES: readonly ChargeKind[] = ["other", "discount"];
export const CHARGE_LABEL_MIN = 2;
export const CHARGE_LABEL_MAX = 60;
/** Lines added in one go, and lines a month can hold. */
export const CHARGES_PER_ADD = 6;
export const CHARGES_PER_MONTH = 12;
export const RENT_MIN = 500;
/** A rent change can start up to this many months after this month. */
export const RENT_CHANGE_MONTHS_AHEAD = 12;
export const DUE_DAY_MAX = 28;

const monthId = z.string().regex(/^\d{4}-\d{2}-01$/, "monthInvalid");

export const chargeIdSchema = z.uuid("generic");

const chargeLineSchema = z
  .object({
    kind: z.enum(CHARGE_KINDS, { error: "choiceRequired" }),
    label: optionalText(CHARGE_LABEL_MAX),
    amount: requiredInt(1, AMOUNT_MAX),
  })
  .superRefine((v, ctx) => {
    if (LABELLED_CHARGES.includes(v.kind) && (!v.label || v.label.length < CHARGE_LABEL_MIN)) {
      ctx.addIssue({ code: "custom", path: ["label"], message: "chargeLabelRequired" });
    }
  });

export const addChargesSchema = z.object({
  tenancyId: tenancyIdSchema,
  month: monthId,
  lines: z.array(chargeLineSchema).min(1, "chargesEmpty").max(CHARGES_PER_ADD, "chargeLimit"),
});

export type AddChargesInput = z.input<typeof addChargesSchema>;

export const rentChangeSchema = z.object({
  tenancyId: tenancyIdSchema,
  fromMonth: monthId,
  monthlyRent: requiredInt(RENT_MIN, AMOUNT_MAX),
});

export type RentChangeInput = z.input<typeof rentChangeSchema>;

export const dueDaySchema = z.object({
  tenancyId: tenancyIdSchema,
  /** Null: back to the Act's 15th of the next month. */
  dueDay: z.number().int().min(1, "dueDayInvalid").max(DUE_DAY_MAX, "dueDayInvalid").nullable(),
  nextMonth: z.boolean(),
});

export type DueDayInput = z.input<typeof dueDaySchema>;
