"use client";

import { DoorOpen } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import type { ErrorKey } from "@/lib/actions/result";
import { endTenancy } from "@/lib/actions/tenancy";
import { formatDate } from "@/lib/format";
import { dhakaToday } from "@/lib/validation/request";
import { END_NOTE_MAX, TENANCY_END_REASONS, earliestEndDate } from "@/lib/validation/tenancy";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";

type Reason = (typeof TENANCY_END_REASONS)[number];

/**
 * The landlord side ends a tenancy (H1): the last day, a reason from a fixed
 * list, and a note (needed for "another reason"). The database checks the
 * same rules again, makes the unit vacant and tells the tenant.
 */
export function EndTenancyForm({
  tenancyId,
  tenantName,
  unitLabel,
  startDate,
  createdAt,
}: {
  tenancyId: string;
  tenantName: string;
  unitLabel: string;
  startDate: string;
  createdAt: string;
}) {
  const t = useTranslations("Tenancy");
  const tEnum = useTranslations("Enums");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const today = dhakaToday();
  const earliest = earliestEndDate(startDate, createdAt);
  const [open, setOpen] = useState(false);
  const [endedOn, setEndedOn] = useState(today < earliest ? earliest : today);
  const [reason, setReason] = useState<Reason | null>(null);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setErrors({});
    if (!reason) return setErrors({ reason: "choiceRequired" });
    if (endedOn < earliest || endedOn > today) return setErrors({ endedOn: "endDateInvalid" });
    if (reason === "other" && note.trim().length < 3) return setErrors({ note: "detailsRequired" });
    if (!window.confirm(t("endConfirmDialog", { name: tenantName, label: unitLabel }))) return;
    startTransition(async () => {
      const result = await endTenancy({ tenancyId, endedOn, reason, note });
      if (!result.ok) {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length) setErrors(result.fieldErrors);
        else setError(result.error);
        if (result.error === "tenancyChanged") router.refresh();
        return;
      }
      // The action revalidated; no router.refresh, it would cancel this navigation.
      router.replace(`/dashboard/tenancies/${tenancyId}?done=ended`, { scroll: false });
    });
  }

  if (!open) {
    return (
      <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
        <h2 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
          <DoorOpen className="size-5 text-muted-foreground" aria-hidden />
          {t("endTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("endBody", { name: tenantName })}</p>
        <Button
          variant="outline"
          className="w-fit border-destructive/40 text-destructive hover:text-destructive"
          onClick={() => setOpen(true)}
        >
          <DoorOpen aria-hidden />
          {t("endOpen")}
        </Button>
      </section>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-xl border border-destructive/30 bg-card p-5"
    >
      <h2 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
        <DoorOpen className="size-5 text-destructive" aria-hidden />
        {t("endTitle")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("endBody", { name: tenantName })}</p>

      <FormField
        id={`${id}-date`}
        label={t("endDate")}
        error={errors.endedOn}
        hint={t("endDateHint", { from: formatDate(earliest, locale) })}
      >
        <Input
          {...fieldAria(`${id}-date`, errors.endedOn, "hint")}
          type="date"
          min={earliest}
          max={today}
          value={endedOn}
          onChange={(e) => setEndedOn(e.target.value)}
          className="max-w-48"
          required
        />
      </FormField>

      <fieldset
        className="flex flex-col gap-2"
        aria-invalid={errors.reason ? true : undefined}
        aria-describedby={errors.reason ? `${id}-reason-error` : undefined}
      >
        <legend className="mb-1 text-sm font-medium">{t("endReasonLegend")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {TENANCY_END_REASONS.map((r) => (
            <label
              key={r}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-2.5 text-sm transition-colors hover:bg-muted",
                "has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
              )}
            >
              <input
                type="radio"
                name={`${id}-reason`}
                value={r}
                checked={reason === r}
                onChange={() => setReason(r)}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span>{tEnum(`tenancyEndReason.${r}`)}</span>
            </label>
          ))}
        </div>
        {errors.reason && (
          <ErrorLine id={`${id}-reason-error`} error={errors.reason} />
        )}
      </fieldset>

      <FormField
        id={`${id}-note`}
        label={reason === "other" ? t("endNoteOther") : t("endNoteOptional")}
        error={errors.note}
        hint={t("endNoteShared")}
      >
        <Textarea
          {...fieldAria(`${id}-note`, errors.note, "hint")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={END_NOTE_MAX}
          rows={2}
          placeholder={t("endNotePlaceholder")}
        />
      </FormField>

      <p className="text-xs text-muted-foreground">
        {t("endLegal")}{" "}
        <Link href="/rights" className="underline underline-offset-2 hover:text-foreground">
          {t("endLegalLink")}
        </Link>
      </p>

      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? t("ending") : t("endConfirm")}
        </Button>
      </div>
    </form>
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
