"use client";

import { HandCoins } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import type { ErrorKey } from "@/lib/actions/result";
import { recordRentPayment } from "@/lib/actions/rent";
import { formatDate, formatTaka } from "@/lib/format";
import { toAsciiDigits } from "@/lib/phone";
import { formatMonth, monthOf } from "@/lib/rent";
import { addDays, dhakaToday } from "@/lib/validation/request";
import { PAYMENT_METHODS, REFERENCE_MAX } from "@/lib/validation/rent";
import { earliestEndDate } from "@/lib/validation/tenancy";
import { cn } from "@/lib/utils";
import type { PaymentKind, PaymentMethod } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";

/**
 * The landlord side records a payment (H2): rent for a month, or the
 * advance. It becomes a numbered receipt at once and the form opens it. The
 * database checks the same rules again, and that the amount is not more
 * than what is still due.
 */
export function RecordPaymentForm({
  tenancyId,
  tenantName,
  openMonths,
  advanceLeft,
  startDate,
  createdAt,
}: {
  tenancyId: string;
  tenantName: string;
  /** Months rent can be recorded for, oldest first, with what is still due. */
  openMonths: { month: string; left: number }[];
  advanceLeft: number;
  startDate: string;
  createdAt: string;
}) {
  const t = useTranslations("Rent");
  const tEnum = useTranslations("Enums");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const today = dhakaToday();
  const earliest = addDays(earliestEndDate(startDate, createdAt), -31);
  const current = monthOf(today);
  // The oldest month with rent left up to this month; otherwise the first open one.
  const defaultMonth = openMonths.find((m) => m.month <= current)?.month ?? openMonths[0]?.month ?? "";
  const canRent = openMonths.length > 0;
  const canAdvance = advanceLeft > 0;

  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<PaymentKind>(canRent ? "rent" : "advance");
  const [month, setMonth] = useState(defaultMonth);
  const leftFor = (k: PaymentKind, m: string) =>
    k === "advance" ? advanceLeft : (openMonths.find((o) => o.month === m)?.left ?? 0);
  const [amount, setAmount] = useState(String(leftFor(canRent ? "rent" : "advance", defaultMonth) || ""));
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  if (!canRent && !canAdvance) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="rent-all-paid">
        {t("allPaid")}
      </p>
    );
  }

  const left = leftFor(kind, month);

  function chooseKind(k: PaymentKind) {
    setKind(k);
    setAmount(String(leftFor(k, month) || ""));
    setErrors({});
  }

  function chooseMonth(m: string) {
    setMonth(m);
    setAmount(String(leftFor("rent", m) || ""));
    setErrors({});
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setErrors({});
    const n = Number(toAsciiDigits(amount).replace(/[,\s]/g, ""));
    if (kind === "rent" && !month) return setErrors({ month: "monthInvalid" });
    if (!amount.trim()) return setErrors({ amount: "required" });
    if (!Number.isInteger(n) || n < 1) return setErrors({ amount: "numberInvalid" });
    if (n > left) return setErrors({ amount: "amountTooHigh" });
    if (!paidOn || paidOn > today || paidOn < earliest) return setErrors({ paidOn: "paidDateInvalid" });
    if (!method) return setErrors({ method: "paymentMethodRequired" });
    startTransition(async () => {
      const result = await recordRentPayment({
        tenancyId,
        kind,
        month: kind === "rent" ? month : null,
        amount: n,
        paidOn,
        method,
        reference,
      });
      if (!result.ok) {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length) setErrors(result.fieldErrors);
        else setError(result.error);
        // Someone else recorded or voided a payment meanwhile: show the new numbers.
        if (["monthPaid", "advancePaid", "amountTooHigh", "tenancyChanged"].includes(result.error)) router.refresh();
        return;
      }
      // The action revalidated; no router.refresh, it would cancel this navigation.
      router.replace(`/dashboard/receipts/${result.data.receiptId}?done=recorded`);
    });
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-2">
        <Button className="w-fit" onClick={() => setOpen(true)} data-testid="rent-record-open">
          <HandCoins aria-hidden />
          {t("recordOpen")}
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-xl border border-primary/40 bg-background p-4 sm:p-5"
      data-testid="rent-record-form"
    >
      <h3 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
        <HandCoins className="size-5 text-primary" aria-hidden />
        {t("recordTitle")}
      </h3>
      <p className="text-sm text-muted-foreground">{t("recordBody", { name: tenantName })}</p>

      {canRent && canAdvance && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t("kindLegend")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["rent", "advance"] as const).map((k) => (
              <RadioTile
                key={k}
                name={`${id}-kind`}
                checked={kind === k}
                onChange={() => chooseKind(k)}
                label={k === "rent" ? t("kindRent") : t("kindAdvance", { left: formatTaka(advanceLeft, locale) })}
              />
            ))}
          </div>
        </fieldset>
      )}

      {kind === "rent" ? (
        <FormField id={`${id}-month`} label={t("month")} error={errors.month} hint={t("monthHint")}>
          <NativeSelect
            {...fieldAria(`${id}-month`, errors.month, "hint")}
            value={month}
            onChange={(e) => chooseMonth(e.target.value)}
            className="sm:max-w-80"
          >
            {openMonths.map((m) => (
              <option key={m.month} value={m.month}>
                {t("monthOption", { month: formatMonth(m.month, locale), left: formatTaka(m.left, locale) })}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      ) : (
        <p className="text-sm">{t("advanceLine", { left: formatTaka(advanceLeft, locale) })}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id={`${id}-amount`}
          label={t("amount")}
          error={errors.amount}
          hint={t("amountHint", { left: formatTaka(left, locale) })}
        >
          <Input
            {...fieldAria(`${id}-amount`, errors.amount, "hint")}
            inputMode="numeric"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </FormField>
        <FormField
          id={`${id}-paid`}
          label={t("paidOn")}
          error={errors.paidOn}
          hint={t("paidOnHint", { from: formatDate(earliest, locale) })}
        >
          <Input
            {...fieldAria(`${id}-paid`, errors.paidOn, "hint")}
            type="date"
            min={earliest}
            max={today}
            value={paidOn}
            onChange={(e) => setPaidOn(e.target.value)}
            required
          />
        </FormField>
      </div>

      <fieldset
        className="flex flex-col gap-2"
        aria-invalid={errors.method ? true : undefined}
        aria-describedby={errors.method ? `${id}-method-error` : undefined}
      >
        <legend className="mb-1 text-sm font-medium">{t("methodLegend")}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PAYMENT_METHODS.map((m) => (
            <RadioTile
              key={m}
              name={`${id}-method`}
              checked={method === m}
              onChange={() => setMethod(m)}
              label={tEnum(`paymentMethod.${m}`)}
            />
          ))}
        </div>
        {errors.method && <ErrorLine id={`${id}-method-error`} error={errors.method} />}
      </fieldset>

      <FormField
        id={`${id}-ref`}
        label={t("reference")}
        error={errors.reference}
        hint={method === "cash" || !method ? t("referenceHintCash") : t("referenceHint")}
      >
        <Input
          {...fieldAria(`${id}-ref`, errors.reference, "hint")}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          maxLength={REFERENCE_MAX}
          autoComplete="off"
          className="sm:max-w-80"
        />
      </FormField>

      <p className="text-xs text-muted-foreground">{t("recordNote")}</p>

      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? t("recording") : t("recordConfirm")}
        </Button>
      </div>
    </form>
  );
}

function RadioTile({
  name,
  checked,
  onChange,
  label,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-lg border bg-background p-2.5 text-sm transition-colors hover:bg-muted",
        "has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
      )}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-4 shrink-0 accent-primary" />
      <span className="min-w-0">{label}</span>
    </label>
  );
}

function ErrorLine({ id, error }: { id: string; error: ErrorKey }) {
  const t = useTranslations("Errors");
  return (
    <p id={id} className="text-sm text-destructive">
      {t(error)}
    </p>
  );
}
