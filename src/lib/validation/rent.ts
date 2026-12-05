import { z } from "zod";
import type { PaymentKind, PaymentMethod } from "@/types/database";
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
