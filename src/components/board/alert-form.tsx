"use client";

import { Siren } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { raiseAlert } from "@/lib/actions/board";
import type { ErrorKey } from "@/lib/actions/result";
import { ALERT_KINDS, ALERT_NOTE_MAX, ALERT_PLACE_MAX, ALERT_PLACE_MIN } from "@/lib/board";
import type { AlertKind } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";
import { ALERT_ICON } from "./board-look";

/**
 * H6: a member of the building sends an emergency alert: what is happening,
 * and optionally where and a note. After a confirm, everyone in the building
 * is told at once. When the same kind is already open, the member joins that
 * alert instead.
 */
export function AlertForm({ buildingId, buildingName }: { buildingId: string; buildingName: string }) {
  const t = useTranslations("Alert");
  const tEnum = useTranslations("Enums");
  const router = useRouter();
  const id = useId();
  const [kind, setKind] = useState<AlertKind | null>(null);
  const [place, setPlace] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const found: Record<string, ErrorKey> = {};
    if (!kind) found.kind = "choiceRequired";
    const p = place.trim();
    if (p && p.length < ALERT_PLACE_MIN) found.place = "textTooShort";
    const n = note.trim();
    if (n && n.length < 2) found.note = "textTooShort";
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`${id}-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    if (!window.confirm(t("sendConfirm", { building: buildingName }))) return;
    startTransition(async () => {
      const result = await raiseAlert({ buildingId, kind: kind as AlertKind, place, note });
      if (!result.ok) {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length) setErrors(result.fieldErrors);
        else setError(result.error);
        return;
      }
      router.replace(`/dashboard/alerts/${result.data.id}?done=${result.data.created ? "sent" : "joined"}`);
    });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-6 rounded-xl border border-destructive/40 bg-card p-5"
      data-testid="alert-form"
    >
      <fieldset className="flex flex-col gap-2" id={`${id}-kind`} tabIndex={-1}>
        <legend className="mb-1 text-sm font-medium">{t("kindLegend")}</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ALERT_KINDS.map((k) => {
            const Icon = ALERT_ICON[k];
            return (
              <label
                key={k}
                className="flex cursor-pointer items-center gap-3 rounded-lg border bg-background p-3 text-sm transition-colors hover:bg-muted has-[:checked]:border-destructive has-[:checked]:bg-destructive/5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
              >
                <input
                  type="radio"
                  name={`${id}-kind-radio`}
                  value={k}
                  checked={kind === k}
                  onChange={() => {
                    setKind(k);
                    setErrors((e) => {
                      const next = { ...e };
                      delete next.kind;
                      return next;
                    });
                  }}
                  disabled={pending}
                  className="size-4 shrink-0 accent-destructive"
                  data-testid={`alert-kind-${k}`}
                />
                <Icon className="size-5 shrink-0 text-destructive" aria-hidden />
                <span className="font-medium">{tEnum(`alertKind.${k}`)}</span>
              </label>
            );
          })}
        </div>
        {errors.kind && <p className="text-sm text-destructive">{t("kindRequired")}</p>}
      </fieldset>

      <FormField
        id={`${id}-place`}
        label={t("place")}
        error={errors.place}
        hint={t("placeHint", { min: ALERT_PLACE_MIN, max: ALERT_PLACE_MAX })}
      >
        <Input
          {...fieldAria(`${id}-place`, errors.place, "hint")}
          value={place}
          onChange={(e) => setPlace(e.target.value)}
          maxLength={ALERT_PLACE_MAX}
          placeholder={t("placePlaceholder")}
          disabled={pending}
          data-testid="alert-place"
        />
      </FormField>
      <FormField id={`${id}-note`} label={t("note")} error={errors.note} hint={t("noteHint", { max: ALERT_NOTE_MAX })}>
        <Textarea
          {...fieldAria(`${id}-note`, errors.note, "hint")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={ALERT_NOTE_MAX}
          rows={3}
          placeholder={t("notePlaceholder")}
          disabled={pending}
          data-testid="alert-note"
        />
      </FormField>

      <p className="text-sm text-muted-foreground">{t("whoIsTold", { building: buildingName })}</p>
      <p className="text-xs text-muted-foreground">{t("misuseNote")}</p>
      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="submit" variant="destructive" size="lg" disabled={pending} data-testid="alert-send">
          <Siren aria-hidden />
          {pending ? t("sending") : t("send")}
        </Button>
      </div>
    </form>
  );
}
