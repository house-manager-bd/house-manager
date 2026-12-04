"use client";

import { FileX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import type { ErrorKey } from "@/lib/actions/result";
import { voidRentReceipt } from "@/lib/actions/rent";
import { VOID_REASON_MAX, VOID_REASON_MIN } from "@/lib/validation/rent";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";

/**
 * The landlord side voids a wrong receipt (H2) with a reason. The receipt
 * stays with its number, marked void, and no longer counts in the ledger;
 * the right payment is recorded again as a new receipt. The tenant is told.
 */
export function VoidReceiptForm({ receiptId, receiptNo }: { receiptId: string; receiptNo: string }) {
  const t = useTranslations("Receipt");
  const tCommon = useTranslations("Common");
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setErrors({});
    if (reason.trim().length < VOID_REASON_MIN) return setErrors({ reason: "voidReasonRequired" });
    if (!window.confirm(t("voidConfirmDialog", { no: receiptNo }))) return;
    startTransition(async () => {
      const result = await voidRentReceipt({ receiptId, reason });
      if (!result.ok) {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length) setErrors(result.fieldErrors);
        else setError(result.error);
        if (result.error === "receiptChanged") router.refresh();
        return;
      }
      router.replace(`/dashboard/receipts/${receiptId}?done=voided`, { scroll: false });
    });
  }

  if (!open) {
    return (
      <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
        <h2 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
          <FileX className="size-5 text-muted-foreground" aria-hidden />
          {t("voidSectionTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("voidSectionBody")}</p>
        <Button
          variant="outline"
          className="w-fit border-destructive/40 text-destructive hover:text-destructive"
          onClick={() => setOpen(true)}
          data-testid="receipt-void-open"
        >
          <FileX aria-hidden />
          {t("voidOpen")}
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
        <FileX className="size-5 text-destructive" aria-hidden />
        {t("voidSectionTitle")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("voidSectionBody")}</p>
      <FormField id={`${id}-reason`} label={t("voidReason")} error={errors.reason} hint={t("voidReasonHint")}>
        <Textarea
          {...fieldAria(`${id}-reason`, errors.reason, "hint")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={VOID_REASON_MAX}
          rows={2}
          placeholder={t("voidReasonPlaceholder")}
          required
        />
      </FormField>
      <FormError error={error} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? t("voiding") : t("voidConfirm")}
        </Button>
      </div>
      {/* Where to record the right payment afterwards. */}
      <p className="text-xs text-muted-foreground">{t("voidAfter")}</p>
    </form>
  );
}
