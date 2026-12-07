"use client";

import { MessageSquareReply } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { updateMaintenanceRequest } from "@/lib/actions/maintenance";
import type { ErrorKey } from "@/lib/actions/result";
import { NOTE_MAX, NOTE_MIN, answersFor, noteRequired } from "@/lib/maintenance";
import { cn } from "@/lib/utils";
import type { MaintenanceAnswer, MaintenanceStatus } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";

/**
 * The landlord side answers a maintenance request (H3): work started (or a
 * progress note while it is in progress), done, or declined with a reason.
 * The tenant is told in the app and by email; the note is shown only on the
 * request's page.
 */
export function UpdateMaintenanceForm({
  id: requestId,
  status,
  tenantName,
}: {
  id: string;
  status: MaintenanceStatus;
  tenantName: string;
}) {
  const t = useTranslations("Maintenance");
  const router = useRouter();
  const id = useId();
  const answers = answersFor(status);
  const [answer, setAnswer] = useState<MaintenanceAnswer>(answers[0] ?? "in_progress");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();
  const needsNote = noteRequired(status, answer);

  if (!answers.length) return null;

  function label(a: MaintenanceAnswer) {
    if (a === "in_progress") return status === "in_progress" ? t("answerProgress") : t("answerStart");
    return a === "done" ? t("answerDone") : t("answerDeclined");
  }
  function hint(a: MaintenanceAnswer) {
    if (a === "in_progress") return status === "in_progress" ? t("answerProgressHint") : t("answerStartHint");
    return a === "done" ? t("answerDoneHint") : t("answerDeclinedHint");
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setErrors({});
    const text = note.trim();
    if (needsNote && text.length < NOTE_MIN) return setErrors({ note: "maintenanceNoteRequired" });
    if (text.length > NOTE_MAX) return setErrors({ note: "textTooLong" });
    startTransition(async () => {
      const result = await updateMaintenanceRequest({ id: requestId, status: answer, note: text });
      if (!result.ok) {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length) setErrors(result.fieldErrors);
        else if (result.error === "maintenanceNoteRequired") setErrors({ note: result.error });
        else setError(result.error);
        // Someone else answered, or the tenant withdrew it, meanwhile.
        if (result.error === "maintenanceChanged") router.refresh();
        return;
      }
      setNote("");
      router.replace(`/dashboard/maintenance/${requestId}?done=updated`, { scroll: false });
    });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-xl border border-primary/40 bg-card p-5"
      data-testid="maintenance-update-form"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
          <MessageSquareReply className="size-5 text-primary" aria-hidden />
          {t("updateTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("updateBody", { name: tenantName })}</p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t("answerLegend")}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {answers.map((a) => (
            <label
              key={a}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-2.5 text-sm transition-colors hover:bg-muted",
                "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
                a === "declined"
                  ? "has-[:checked]:border-destructive has-[:checked]:bg-destructive/5"
                  : "has-[:checked]:border-primary has-[:checked]:bg-primary/5",
              )}
            >
              <input
                type="radio"
                name={`${id}-answer`}
                value={a}
                checked={answer === a}
                onChange={() => {
                  setAnswer(a);
                  setErrors({});
                }}
                disabled={pending}
                className={cn("mt-0.5 size-4 shrink-0", a === "declined" ? "accent-destructive" : "accent-primary")}
                data-testid={`maintenance-answer-${a}`}
              />
              <span className="flex min-w-0 flex-col">
                <span>{label(a)}</span>
                <span className="text-xs text-muted-foreground">{hint(a)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <FormField
        id={`${id}-note`}
        label={needsNote ? t("note") : t("noteOptional")}
        error={errors.note}
        hint={t("noteHint", { max: NOTE_MAX })}
      >
        <Textarea
          {...fieldAria(`${id}-note`, errors.note, "hint")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={NOTE_MAX}
          rows={3}
          placeholder={t("notePlaceholder")}
          disabled={pending}
          required={needsNote}
        />
      </FormField>

      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="submit" variant={answer === "declined" ? "destructive" : "default"} disabled={pending}>
          {pending ? t("saving") : t("updateConfirm")}
        </Button>
      </div>
    </form>
  );
}
