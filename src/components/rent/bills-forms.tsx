"use client";

import { CalendarClock, Plus, TrendingUp, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import type { ErrorKey } from "@/lib/actions/result";
import { addRentCharges, removeRentCharge, setRentChange, setRentDueDay } from "@/lib/actions/rent";
import { formatNumber, formatTaka } from "@/lib/format";
import { toAsciiDigits } from "@/lib/phone";
import { formatMonth, type DueRule } from "@/lib/rent";
import {
  AMOUNT_MAX,
  CHARGE_LABEL_MAX,
  CHARGE_LABEL_MIN,
  DUE_DAY_MAX,
  RENT_MIN,
} from "@/lib/validation/rent";
import { cn } from "@/lib/utils";
import type { ChargeKind } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";

// H4 bills and dues: the landlord side's forms on the tenancy page. Each one
// opens from its button; the database checks the same rules again and tells
// the tenant. After saving, the page reloads with ?done=... so the bills
// card shows what happened.

/** "১২,৫০০" or "12500" as a whole number; null when empty; NaN when not a number. */
function parseAmount(text: string) {
  const clean = toAsciiDigits(text).replace(/[,\s]/g, "");
  if (clean === "") return null;
  return /^\d+$/.test(clean) ? Number(clean) : Number.NaN;
}

function amountError(n: number | null, min = 1): ErrorKey | null {
  if (n === null) return null;
  if (!Number.isInteger(n)) return "numberInvalid";
  if (n < min || n > AMOUNT_MAX) return "numberRange";
  return null;
}

const BILL_KINDS = ["electricity", "gas", "water", "service_charge"] as const satisfies readonly ChargeKind[];

/** The landlord side adds bills (and a discount) to one month. */
export function AddBillsForm({
  tenancyId,
  tenantName,
  months,
  defaultMonth,
  adHints,
}: {
  tenancyId: string;
  tenantName: string;
  /** Months bills can be added to, oldest first, with the month's total now. */
  months: { month: string; total: number }[];
  defaultMonth: string;
  /** What the ad said about bills, already in the page's language. */
  adHints: { label: string; value: string }[];
}) {
  const t = useTranslations("Bills");
  const tEnum = useTranslations("Enums");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(defaultMonth);
  const [amounts, setAmounts] = useState<Record<ChargeKind, string>>({
    electricity: "",
    gas: "",
    water: "",
    service_charge: "",
    other: "",
    discount: "",
  });
  const [otherLabel, setOtherLabel] = useState("");
  const [discountLabel, setDiscountLabel] = useState("");
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  if (months.length === 0) return null;

  function setAmount(kind: ChargeKind, value: string) {
    setAmounts((a) => ({ ...a, [kind]: value }));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const found: Record<string, ErrorKey> = {};
    const lines: { kind: ChargeKind; label: string | null; amount: number }[] = [];
    for (const kind of [...BILL_KINDS, "other", "discount"] as const) {
      const n = parseAmount(amounts[kind]);
      const bad = amountError(n);
      if (bad) {
        found[kind] = bad;
        continue;
      }
      const label = kind === "other" ? otherLabel.trim() : kind === "discount" ? discountLabel.trim() : "";
      if (kind === "other" || kind === "discount") {
        if (n === null && label) found[kind] = "required";
        if (n !== null && label.length < CHARGE_LABEL_MIN) found[`${kind}Label`] = "chargeLabelRequired";
      }
      if (n !== null) lines.push({ kind, label: label || null, amount: n });
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    if (lines.length === 0) return setError("chargesEmpty");
    startTransition(async () => {
      const result = await addRentCharges({ tenancyId, month, lines });
      if (!result.ok) {
        setError(result.error);
        if (["chargeBelowPaid", "tenancyChanged", "monthInvalid"].includes(result.error)) router.refresh();
        return;
      }
      setOpen(false);
      setAmounts({ electricity: "", gas: "", water: "", service_charge: "", other: "", discount: "" });
      setOtherLabel("");
      setDiscountLabel("");
      // The action revalidated; no router.refresh, it would cancel this navigation.
      router.replace(`/dashboard/tenancies/${tenancyId}?done=bills#bills`, { scroll: false });
    });
  }

  if (!open) {
    return (
      <Button className="w-fit" onClick={() => setOpen(true)} data-testid="bills-add-open">
        <Plus aria-hidden />
        {t("addOpen")}
      </Button>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${id}-title`}
      className="flex basis-full flex-col gap-4 rounded-xl border border-primary/40 bg-background p-4 sm:p-5"
      data-testid="bills-add-form"
    >
      <h3 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
        <Plus className="size-5 text-primary" aria-hidden />
        {t("addTitle")}
      </h3>
      <p className="text-sm text-muted-foreground">{t("addBody", { name: tenantName })}</p>

      {adHints.length > 0 && (
        <div className="rounded-lg bg-muted/50 px-3 py-2 text-sm" data-testid="bills-ad-hints">
          <p className="text-xs font-medium text-muted-foreground">{t("adHintsTitle")}</p>
          <ul className="mt-1 flex flex-col gap-0.5">
            {adHints.map((h) => (
              <li key={h.label}>
                <span className="text-muted-foreground">{h.label}:</span> {h.value}
              </li>
            ))}
          </ul>
        </div>
      )}

      <FormField id={`${id}-month`} label={t("month")} hint={t("monthHint")}>
        <NativeSelect
          {...fieldAria(`${id}-month`, undefined, "hint")}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="sm:max-w-80"
          data-testid="bills-month"
        >
          {months.map((m) => (
            <option key={m.month} value={m.month}>
              {t("monthOption", { month: formatMonth(m.month, locale), total: formatTaka(m.total, locale) })}
            </option>
          ))}
        </NativeSelect>
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        {BILL_KINDS.map((kind) => (
          <FormField
            key={kind}
            id={`${id}-${kind}`}
            label={t("amountFor", { kind: tEnum(`chargeKind.${kind}`) })}
            error={errors[kind]}
          >
            <Input
              {...fieldAria(`${id}-${kind}`, errors[kind])}
              inputMode="numeric"
              autoComplete="off"
              value={amounts[kind]}
              onChange={(e) => setAmount(kind, e.target.value)}
              data-testid={`bills-amount-${kind}`}
            />
          </FormField>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <FormField id={`${id}-other-label`} label={t("otherName")} error={errors.otherLabel}>
          <Input
            {...fieldAria(`${id}-other-label`, errors.otherLabel)}
            value={otherLabel}
            onChange={(e) => setOtherLabel(e.target.value)}
            maxLength={CHARGE_LABEL_MAX}
            placeholder={t("otherPlaceholder")}
            autoComplete="off"
            data-testid="bills-other-label"
          />
        </FormField>
        <FormField id={`${id}-other`} label={t("otherAmount")} error={errors.other}>
          <Input
            {...fieldAria(`${id}-other`, errors.other)}
            inputMode="numeric"
            autoComplete="off"
            value={amounts.other}
            onChange={(e) => setAmount("other", e.target.value)}
            data-testid="bills-amount-other"
          />
        </FormField>
      </div>

      <fieldset className="flex flex-col gap-3 rounded-lg border border-dashed p-3">
        <legend className="px-1 text-sm font-medium">{tEnum("chargeKind.discount")}</legend>
        <p className="text-xs text-muted-foreground">{t("discountHint")}</p>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <FormField id={`${id}-discount-label`} label={t("discountName")} error={errors.discountLabel}>
            <Input
              {...fieldAria(`${id}-discount-label`, errors.discountLabel)}
              value={discountLabel}
              onChange={(e) => setDiscountLabel(e.target.value)}
              maxLength={CHARGE_LABEL_MAX}
              placeholder={t("discountPlaceholder")}
              autoComplete="off"
              data-testid="bills-discount-label"
            />
          </FormField>
          <FormField id={`${id}-discount`} label={t("discountAmount")} error={errors.discount}>
            <Input
              {...fieldAria(`${id}-discount`, errors.discount)}
              inputMode="numeric"
              autoComplete="off"
              value={amounts.discount}
              onChange={(e) => setAmount("discount", e.target.value)}
              data-testid="bills-amount-discount"
            />
          </FormField>
        </div>
      </fieldset>

      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" disabled={pending} data-testid="bills-add-confirm">
          {pending ? t("adding") : t("addConfirm")}
        </Button>
      </div>
    </form>
  );
}

/** The landlord side removes one wrong line (kept as removed; the tenant is told). */
export function RemoveChargeButton({
  chargeId,
  tenancyId,
  line,
  month,
  amount,
  tenantName,
}: {
  chargeId: string;
  tenancyId: string;
  /** The line's name and the month, already in the page's language. */
  line: string;
  month: string;
  amount: string;
  tenantName: string;
}) {
  const t = useTranslations("Bills");
  const tErrors = useTranslations("Errors");
  const router = useRouter();
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    if (!window.confirm(t("removeConfirm", { line, amount, month, name: tenantName }))) return;
    setError(null);
    startTransition(async () => {
      const result = await removeRentCharge(chargeId);
      if (!result.ok) {
        setError(result.error);
        if (result.error === "chargeChanged") router.refresh();
        return;
      }
      router.replace(`/dashboard/tenancies/${tenancyId}?done=billRemoved#bills`, { scroll: false });
    });
  }

  // The error takes a row of its own under the line (the line's list item wraps).
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={remove}
        disabled={pending}
        aria-label={t("removeLabel", { line, month })}
        className="h-7 shrink-0 px-2 text-muted-foreground hover:text-destructive"
        data-testid="bills-remove"
      >
        <X aria-hidden />
        <span className="hidden sm:inline">{pending ? t("removing") : t("remove")}</span>
      </Button>
      {error && (
        <span role="alert" className="basis-full text-right text-xs text-destructive">
          {tErrors(error)}
        </span>
      )}
    </>
  );
}

/** The landlord side sets a new monthly rent from a month on. */
export function RentChangeForm({
  tenancyId,
  tenantName,
  months,
}: {
  tenancyId: string;
  tenantName: string;
  /** Months the new rent can start from, oldest first, with the rent they have now. */
  months: { month: string; rent: number }[];
}) {
  const t = useTranslations("Bills");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(months[0]?.month ?? "");
  const [rent, setRent] = useState("");
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setErrors({});
    const n = parseAmount(rent);
    if (n === null) return setErrors({ rent: "required" });
    const bad = amountError(n, RENT_MIN);
    if (bad) return setErrors({ rent: bad });
    startTransition(async () => {
      const result = await setRentChange({ tenancyId, fromMonth: month, monthlyRent: n as number });
      if (!result.ok) {
        if (result.fieldErrors?.monthlyRent) setErrors({ rent: result.fieldErrors.monthlyRent });
        else setError(result.error);
        if (["rentChangePaid", "tenancyChanged"].includes(result.error)) router.refresh();
        return;
      }
      setOpen(false);
      setRent("");
      router.replace(`/dashboard/tenancies/${tenancyId}?done=rent#bills`, { scroll: false });
    });
  }

  if (!open) {
    return (
      <Button variant="outline" className="w-fit" onClick={() => setOpen(true)} data-testid="rent-change-open">
        <TrendingUp aria-hidden />
        {t("rentOpen")}
      </Button>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${id}-title`}
      className="flex basis-full flex-col gap-4 rounded-xl border border-primary/40 bg-background p-4 sm:p-5"
      data-testid="rent-change-form"
    >
      <h3 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
        <TrendingUp className="size-5 text-primary" aria-hidden />
        {t("rentTitle")}
      </h3>
      <p className="text-sm text-muted-foreground">{t("rentBody", { name: tenantName })}</p>
      {months.length === 0 ? (
        <p className="text-sm" data-testid="rent-change-none">
          {t("rentNoMonths")}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id={`${id}-rent`} label={t("rentNew")} error={errors.rent}>
            <Input
              {...fieldAria(`${id}-rent`, errors.rent)}
              inputMode="numeric"
              autoComplete="off"
              value={rent}
              onChange={(e) => setRent(e.target.value)}
              data-testid="rent-change-amount"
            />
          </FormField>
          <FormField id={`${id}-from`} label={t("rentFrom")} hint={t("rentFromHint")}>
            <NativeSelect
              {...fieldAria(`${id}-from`, undefined, "hint")}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              data-testid="rent-change-month"
            >
              {months.map((m) => (
                <option key={m.month} value={m.month}>
                  {t("rentChangeLine", { month: formatMonth(m.month, locale), rent: formatTaka(m.rent, locale) })}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {t("rentLegal")}{" "}
        <Link href="/rights" className="underline underline-offset-2 hover:text-foreground">
          {t("rightsLink")}
        </Link>
      </p>
      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          {tCommon("cancel")}
        </Button>
        {months.length > 0 && (
          <Button type="submit" disabled={pending} data-testid="rent-change-confirm">
            {pending ? t("saving") : t("rentConfirm")}
          </Button>
        )}
      </div>
    </form>
  );
}

/** The landlord side records the agreed due day, or goes back to the law's rule. */
export function DueDayForm({
  tenancyId,
  tenantName,
  rule,
}: {
  tenancyId: string;
  tenantName: string;
  rule: DueRule;
}) {
  const t = useTranslations("Bills");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(rule !== null);
  const [day, setDay] = useState(String(rule?.day ?? 5));
  const [nextMonth, setNextMonth] = useState(rule?.nextMonth ?? false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const n = Number(day);
    if (agreed && !(Number.isInteger(n) && n >= 1 && n <= DUE_DAY_MAX)) return setError("dueDayInvalid");
    startTransition(async () => {
      const result = await setRentDueDay({ tenancyId, dueDay: agreed ? n : null, nextMonth });
      if (!result.ok) {
        setError(result.error);
        if (result.error === "tenancyChanged") router.refresh();
        return;
      }
      setOpen(false);
      router.replace(`/dashboard/tenancies/${tenancyId}?done=dueDay#bills`, { scroll: false });
    });
  }

  if (!open) {
    return (
      <Button variant="outline" className="w-fit" onClick={() => setOpen(true)} data-testid="due-day-open">
        <CalendarClock aria-hidden />
        {t("dueOpen")}
      </Button>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${id}-title`}
      className="flex basis-full flex-col gap-4 rounded-xl border border-primary/40 bg-background p-4 sm:p-5"
      data-testid="due-day-form"
    >
      <h3 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
        <CalendarClock className="size-5 text-primary" aria-hidden />
        {t("dueTitle")}
      </h3>
      <p className="text-sm text-muted-foreground">{t("dueBody", { name: tenantName })}</p>

      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{t("dueTitle")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <RadioTile name={`${id}-kind`} checked={!agreed} onChange={() => setAgreed(false)} label={t("dueLawOption")} />
          <RadioTile name={`${id}-kind`} checked={agreed} onChange={() => setAgreed(true)} label={t("dueAgreedOption")} />
        </div>
      </fieldset>

      {agreed && (
        <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <FormField id={`${id}-day`} label={t("dueDayLabel")} hint={t("dueDayHint")}>
            <NativeSelect
              {...fieldAria(`${id}-day`, undefined, "hint")}
              value={day}
              onChange={(e) => setDay(e.target.value)}
              data-testid="due-day-day"
            >
              {Array.from({ length: DUE_DAY_MAX }, (_, i) => i + 1).map((d) => (
                <option key={d} value={String(d)}>
                  {formatNumber(d, locale)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">{t("dueWhich")}</legend>
            <RadioTile name={`${id}-which`} checked={!nextMonth} onChange={() => setNextMonth(false)} label={t("dueSameOption")} />
            <RadioTile name={`${id}-which`} checked={nextMonth} onChange={() => setNextMonth(true)} label={t("dueNextOption")} />
          </fieldset>
        </div>
      )}

      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" disabled={pending} data-testid="due-day-confirm">
          {pending ? t("saving") : t("dueConfirm")}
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
