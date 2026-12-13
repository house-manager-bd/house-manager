"use client";

import { Info, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import type { ErrorKey } from "@/lib/actions/result";
import { saveAgreement } from "@/lib/actions/papers";
import { toAsciiDigits } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { ADDRESS_MAX } from "@/lib/validation/offer";
import {
  EXTRA_TERMS_MAX,
  FURNISHINGS_MAX,
  METER_MAX,
  NAME_MAX,
  PAYERS,
  PAYERS_OR_NONE,
  TERM_REGISTRATION_MONTHS,
} from "@/lib/validation/papers";
import type { AgreementRow, UtilityPayerOrNone } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";

// H5: the landlord side prepares the rental agreement. Rent, advance, start
// date, due day and both parties come from the tenancy; this form takes the
// rest of the template's blanks. The member who is the first party also
// gives their own details once (the NID is encrypted on the server).

type Terms = Omit<AgreementRow, "tenancy_id" | "created_at" | "updated_at">;

const str = (v: number | string | null) => (v === null ? "" : String(v));

export function AgreementEditor({
  tenancyId,
  terms,
  own,
  fixed,
}: {
  tenancyId: string;
  /** The saved terms, or the defaults from the ad the first time. */
  terms: Terms;
  /** The member's own details when they are the first party; null otherwise. */
  own: { fatherName: string; address: string; nidLast4: string | null } | null;
  /** What the agreement takes from the tenancy, already in words. */
  fixed: { rent: string; advance: string; start: string; due: string; advanceOverLimit: boolean; firstPartyNote: string | null };
}) {
  const t = useTranslations("AgreementEdit");
  const tEnum = useTranslations("Enums");
  const tCommon = useTranslations("Common");
  const router = useRouter();
  const id = useId();
  const [v, setV] = useState({
    termMonths: str(terms.term_months),
    rentNoticeDays: str(terms.rent_notice_days),
    endNoticeDays: str(terms.end_notice_days),
    advanceReturnDays: str(terms.advance_return_days),
    electricityMeter: str(terms.electricity_meter),
    serviceAmount: str(terms.service_amount),
    furnishings: str(terms.furnishings),
    extraTerms: str(terms.extra_terms),
  });
  const [electricityBy, setElectricityBy] = useState(terms.electricity_by);
  const [gasBy, setGasBy] = useState<UtilityPayerOrNone>(terms.gas_by);
  const [waterBy, setWaterBy] = useState(terms.water_by);
  const [serviceBy, setServiceBy] = useState<UtilityPayerOrNone>(terms.service_by);
  const [mine, setMine] = useState({ fatherName: own?.fatherName ?? "", address: own?.address ?? "", nid: "" });
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  const term = Number(toAsciiDigits(v.termMonths).trim());
  const set = (key: keyof typeof v) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setV((s) => ({ ...s, [key]: event.target.value }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setErrors({});
    startTransition(async () => {
      const result = await saveAgreement({
        tenancyId,
        ...v,
        electricityBy,
        gasBy,
        waterBy,
        serviceBy,
        serviceAmount: serviceBy === "none" ? "" : v.serviceAmount,
        own: own ? mine : null,
      });
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setError(result.fieldErrors && Object.keys(result.fieldErrors).length > 0 ? "checkMarkedFields" : result.error);
        if (result.error === "tenancyChanged") router.refresh();
        requestAnimationFrame(() => {
          document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
        });
        return;
      }
      router.replace(`/dashboard/tenancies/${tenancyId}/agreement?done=saved`);
    });
  }

  function NumberBox({ name, label, hint, testId }: { name: keyof typeof v; label: string; hint?: string; testId?: string }) {
    const fid = `${id}-${name}`;
    return (
      <FormField id={fid} label={label} hint={hint} error={errors[name]}>
        <Input
          {...fieldAria(fid, errors[name], hint)}
          inputMode="numeric"
          value={v[name]}
          onChange={set(name)}
          maxLength={7}
          data-testid={testId}
        />
      </FormField>
    );
  }

  function Payers<T extends string>({
    legend,
    options,
    value,
    onChange,
    testId,
  }: {
    legend: string;
    options: readonly T[];
    value: T;
    onChange: (v: T) => void;
    testId: string;
  }) {
    return (
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{legend}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {options.map((o) => (
            <label key={o} className={tileClass}>
              <input
                type="radio"
                name={`${id}-${testId}`}
                checked={value === o}
                onChange={() => onChange(o)}
                className="size-4 shrink-0 accent-primary"
                data-testid={`${testId}-${o}`}
              />
              <span className="min-w-0">{tEnum(`utilityPayer.${o as UtilityPayerOrNone}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="agreement-edit-form">
      <Section title={t("sectionFixed")} body={t("fixedBody")}>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {[
            [t("rent"), fixed.rent],
            [t("advance"), fixed.advance],
            [t("start"), fixed.start],
            [t("due"), fixed.due],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {fixed.advanceOverLimit && (
          <p className="flex items-start gap-2 rounded-lg border border-accent/50 bg-accent/10 p-3 text-sm" data-testid="agreement-advance-warning">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
            {t("advanceWarning")}
          </p>
        )}
      </Section>

      <Section title={t("sectionTerm")}>
        <div className="grid gap-4 sm:grid-cols-2">
          {NumberBox({ name: "termMonths", label: t("termMonths"), hint: t("termHint"), testId: "agreement-edit-term" })}
        </div>
        {Number.isInteger(term) && term > TERM_REGISTRATION_MONTHS && (
          <p className="flex items-start gap-2 text-sm text-muted-foreground" data-testid="agreement-registration-note">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("registrationNote")}
          </p>
        )}
      </Section>

      <Section title={t("sectionNotice")} body={t("noticeBody")}>
        <div className="grid gap-4 sm:grid-cols-3">
          {NumberBox({ name: "rentNoticeDays", label: t("rentNoticeDays"), testId: "agreement-edit-rent-notice" })}
          {NumberBox({ name: "endNoticeDays", label: t("endNoticeDays"), testId: "agreement-edit-end-notice" })}
          {NumberBox({ name: "advanceReturnDays", label: t("advanceReturnDays"), testId: "agreement-edit-advance-days" })}
        </div>
      </Section>

      <Section title={t("sectionUtilities")} body={t("utilitiesBody")}>
        {Payers({ legend: t("electricity"), options: PAYERS, value: electricityBy, onChange: setElectricityBy, testId: "agreement-edit-electricity" })}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id={`${id}-meter`} label={t("meter")} hint={t("optional")} error={errors.electricityMeter}>
            <Input
              {...fieldAria(`${id}-meter`, errors.electricityMeter, "hint")}
              value={v.electricityMeter}
              onChange={set("electricityMeter")}
              maxLength={METER_MAX}
              data-testid="agreement-edit-meter"
            />
          </FormField>
        </div>
        {Payers({ legend: t("gas"), options: PAYERS_OR_NONE, value: gasBy, onChange: setGasBy, testId: "agreement-edit-gas" })}
        {Payers({ legend: t("water"), options: PAYERS, value: waterBy, onChange: setWaterBy, testId: "agreement-edit-water" })}
        {Payers({ legend: t("service"), options: PAYERS_OR_NONE, value: serviceBy, onChange: setServiceBy, testId: "agreement-edit-service" })}
        {serviceBy !== "none" && (
          <div className="grid gap-4 sm:grid-cols-2">
            {NumberBox({ name: "serviceAmount", label: t("serviceAmount"), hint: t("optional"), testId: "agreement-edit-service-amount" })}
          </div>
        )}
      </Section>

      <Section title={t("sectionMore")}>
        <FormField id={`${id}-furnishings`} label={t("furnishings")} hint={t("furnishingsHint")} error={errors.furnishings}>
          <Textarea
            {...fieldAria(`${id}-furnishings`, errors.furnishings, "hint")}
            value={v.furnishings}
            onChange={set("furnishings")}
            maxLength={FURNISHINGS_MAX}
            rows={3}
            data-testid="agreement-edit-furnishings"
          />
        </FormField>
        <FormField id={`${id}-extra`} label={t("extraTerms")} hint={t("extraTermsHint")} error={errors.extraTerms}>
          <Textarea
            {...fieldAria(`${id}-extra`, errors.extraTerms, "hint")}
            value={v.extraTerms}
            onChange={set("extraTerms")}
            maxLength={EXTRA_TERMS_MAX}
            rows={4}
            data-testid="agreement-edit-extra"
          />
        </FormField>
      </Section>

      {own ? (
        <Section title={t("sectionOwn")} body={t("ownBody")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id={`${id}-own-father`} label={t("ownFather")} error={errors["own.fatherName"]}>
              <Input
                {...fieldAria(`${id}-own-father`, errors["own.fatherName"])}
                value={mine.fatherName}
                onChange={(e) => setMine((m) => ({ ...m, fatherName: e.target.value }))}
                maxLength={NAME_MAX}
                data-testid="agreement-edit-own-father"
              />
            </FormField>
            <FormField
              id={`${id}-own-nid`}
              label={t("ownNid")}
              hint={own.nidLast4 ? t("ownNidSaved", { last4: own.nidLast4 }) : t("ownNidHint")}
              error={errors["own.nid"]}
            >
              <Input
                {...fieldAria(`${id}-own-nid`, errors["own.nid"], "hint")}
                inputMode="numeric"
                autoComplete="off"
                value={mine.nid}
                onChange={(e) => setMine((m) => ({ ...m, nid: e.target.value }))}
                maxLength={24}
                data-testid="agreement-edit-own-nid"
              />
            </FormField>
          </div>
          <FormField id={`${id}-own-address`} label={t("ownAddress")} error={errors["own.address"]}>
            <Textarea
              {...fieldAria(`${id}-own-address`, errors["own.address"])}
              value={mine.address}
              onChange={(e) => setMine((m) => ({ ...m, address: e.target.value }))}
              maxLength={ADDRESS_MAX}
              rows={2}
              data-testid="agreement-edit-own-address"
            />
          </FormField>
        </Section>
      ) : (
        fixed.firstPartyNote && (
          <p className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-sm" data-testid="agreement-first-party-note">
            <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            {fixed.firstPartyNote}
          </p>
        )
      )}

      <p className="text-sm text-muted-foreground">{t("legalNote")}</p>
      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button asChild variant="ghost" disabled={pending}>
          <Link href={`/dashboard/tenancies/${tenancyId}#papers`}>{tCommon("cancel")}</Link>
        </Button>
        <Button type="submit" disabled={pending} data-testid="agreement-edit-save">
          {pending ? t("saving") : t("save")}
        </Button>
      </div>
    </form>
  );
}

const tileClass = cn(
  "flex cursor-pointer items-center gap-3 rounded-lg border bg-background p-2.5 text-sm transition-colors hover:bg-muted",
  "has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
);

function Section({ title, body, children }: { title: string; body?: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        {body && <p className="text-sm text-muted-foreground">{body}</p>}
      </div>
      {children}
    </section>
  );
}
