"use client";

import { ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { closeAlert } from "@/lib/actions/board";
import type { ErrorKey } from "@/lib/actions/result";
import { ALERT_CLOSE_KINDS, ALERT_NOTE_MAX } from "@/lib/board";
import type { AlertCloseKind } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";

/** H6: the sender or the landlord side closes an alert: all clear, or a false alarm. Everyone is told. */
export function CloseAlertForm({ alertId }: { alertId: string }) {
  const t = useTranslations("Alert");
  const router = useRouter();
  const id = useId();
  const [closeKind, setCloseKind] = useState<AlertCloseKind>("all_clear");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setErrors({});
    const n = note.trim();
    if (n && n.length < 2) return setErrors({ note: "textTooShort" });
    startTransition(async () => {
      const result = await closeAlert({ alertId, closeKind, note });
      if (!result.ok) {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length) setErrors(result.fieldErrors);
        else setError(result.error);
        if (result.error === "alertClosed") router.refresh();
        return;
      }
      router.replace(`/dashboard/alerts/${alertId}?done=closed`, { scroll: false });
    });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-xl border bg-card p-5"
      data-testid="alert-close-form"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="size-5 text-primary" aria-hidden />
          {t("closeTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("closeBody")}</p>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{t("closeTitle")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {ALERT_CLOSE_KINDS.map((k) => (
            <label
              key={k}
              className="flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 text-sm transition-colors hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
            >
              <input
                type="radio"
                name={`${id}-close`}
                value={k}
                checked={closeKind === k}
                onChange={() => setCloseKind(k)}
                disabled={pending}
                className="mt-0.5 size-4 shrink-0 accent-primary"
                data-testid={`alert-close-${k}`}
              />
              <span className="flex flex-col">
                <span className="font-medium">{k === "all_clear" ? t("closeAllClear") : t("closeFalse")}</span>
                <span className="text-xs text-muted-foreground">
                  {k === "all_clear" ? t("closeAllClearHint") : t("closeFalseHint")}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <FormField id={`${id}-note`} label={t("closeNote")} error={errors.note} hint={t("noteHint", { max: ALERT_NOTE_MAX })}>
        <Textarea
          {...fieldAria(`${id}-note`, errors.note, "hint")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={ALERT_NOTE_MAX}
          rows={2}
          disabled={pending}
          data-testid="alert-close-note"
        />
      </FormField>
      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="submit" disabled={pending} data-testid="alert-close-submit">
          {pending ? t("closing") : t("closeSubmit")}
        </Button>
      </div>
    </form>
  );
}
