"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import type { ErrorKey } from "@/lib/actions/result";
import { saveDmpForm } from "@/lib/actions/papers";
import { formatBdPhoneLocal } from "@/lib/phone";
import { cn } from "@/lib/utils";
import {
  EDUCATION_MAX,
  EMAIL_MAX,
  MARITAL_STATUSES,
  MEMBERS_MAX,
  NAME_MAX,
  OCCUPATION_MAX,
  REASON_MAX,
  RELATION_MAX,
  RELIGIONS,
  SHORT_ADDRESS_MAX,
  WORKPLACE_MAX,
  latestBirthDate,
} from "@/lib/validation/papers";
import type { DmpFormRow } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";

// H5: the tenant fills in the rest of the DMP tenant form. Only what the app
// does not know yet is asked; the server checks everything again (zod and
// save_dmp_form) and the landlord side is told.

type MemberDraft = { name: string; age: string; occupation: string; phone: string };

type Fields = {
  fatherName: string;
  birthDate: string;
  maritalStatus: string;
  religion: string;
  education: string;
  occupation: string;
  workplace: string;
  email: string;
  emergencyName: string;
  emergencyRelation: string;
  emergencyPhone: string;
  emergencyAddress: string;
  workerName: string;
  workerPhone: string;
  workerAddress: string;
  driverName: string;
  driverPhone: string;
  driverAddress: string;
  prevLandlordName: string;
  prevLandlordPhone: string;
  prevAddress: string;
  leaveReason: string;
};

function startFields(form: DmpFormRow | null, occupation: string, email: string | null): Fields {
  const s = (v: string | null | undefined) => v ?? "";
  const p = (v: string | null | undefined) => formatBdPhoneLocal(v ?? null);
  return {
    fatherName: s(form?.father_name),
    birthDate: s(form?.birth_date),
    maritalStatus: s(form?.marital_status),
    religion: s(form?.religion),
    education: s(form?.education),
    occupation: form?.occupation ?? occupation,
    workplace: s(form?.workplace),
    email: form ? s(form.email) : s(email),
    emergencyName: s(form?.emergency_name),
    emergencyRelation: s(form?.emergency_relation),
    emergencyPhone: p(form?.emergency_phone),
    emergencyAddress: s(form?.emergency_address),
    workerName: s(form?.worker_name),
    workerPhone: p(form?.worker_phone),
    workerAddress: s(form?.worker_address),
    driverName: s(form?.driver_name),
    driverPhone: p(form?.driver_phone),
    driverAddress: s(form?.driver_address),
    prevLandlordName: s(form?.prev_landlord_name),
    prevLandlordPhone: p(form?.prev_landlord_phone),
    prevAddress: s(form?.prev_address),
    leaveReason: s(form?.leave_reason),
  };
}

export function DmpFormEditor({
  tenancyId,
  form,
  occupation,
  email,
  householdCount,
}: {
  tenancyId: string;
  /** The form as saved, or null the first time. */
  form: DmpFormRow | null;
  /** From the request (F6), until the tenant changes it here. */
  occupation: string;
  /** The account's email, offered the first time. */
  email: string | null;
  /** People in the household, the tenant included (the offer, F8). */
  householdCount: number;
}) {
  const t = useTranslations("DmpForm");
  const tEdit = useTranslations("DmpEdit");
  const tEnum = useTranslations("Enums");
  const tCommon = useTranslations("Common");
  const router = useRouter();
  const id = useId();
  const [fields, setFields] = useState<Fields>(() => startFields(form, occupation, email));
  const [members, setMembers] = useState<MemberDraft[]>(() =>
    (form?.members ?? []).map((m) => ({
      name: m.name,
      age: String(m.age),
      occupation: m.occupation ?? "",
      phone: formatBdPhoneLocal(m.phone),
    })),
  );
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  const set = (key: keyof Fields) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setFields((f) => ({ ...f, [key]: event.target.value }));
  const setMember = (i: number, key: keyof MemberDraft, value: string) =>
    setMembers((list) => list.map((m, j) => (j === i ? { ...m, [key]: value } : m)));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setErrors({});
    startTransition(async () => {
      // The server checks the choice again (an empty one is "choose one").
      const maritalStatus = fields.maritalStatus as (typeof MARITAL_STATUSES)[number];
      const result = await saveDmpForm({ tenancyId, ...fields, maritalStatus, members });
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setError(result.fieldErrors && Object.keys(result.fieldErrors).length > 0 ? "checkMarkedFields" : result.error);
        if (result.error === "tenancyChanged") router.refresh();
        // Bring the first marked field into view.
        const marked = result.fieldErrors ?? {};
        if (Object.keys(marked).length > 0) {
          requestAnimationFrame(() => {
            const first =
              document.querySelector<HTMLElement>("[aria-invalid='true']") ??
              (marked.maritalStatus ? document.querySelector<HTMLElement>("[data-testid^='dmp-edit-marital-']") : null);
            first?.focus();
          });
        }
        return;
      }
      router.replace(`/dashboard/tenancies/${tenancyId}/dmp-form?done=saved`);
    });
  }

  /** One text box with its label, hint and error. */
  function Text({
    name,
    label,
    hint,
    max,
    type = "text",
    autoComplete,
    testId,
    multiline,
  }: {
    name: keyof Fields;
    label: string;
    hint?: string;
    /** The longest text allowed (maxLength). */
    max: number;
    type?: "text" | "tel" | "email" | "date";
    autoComplete?: string;
    testId?: string;
    multiline?: boolean;
  }) {
    const fid = `${id}-${name}`;
    const err = errors[name];
    return (
      <FormField id={fid} label={label} hint={hint} error={err}>
        {multiline ? (
          <Textarea
            {...fieldAria(fid, err, hint)}
            value={fields[name]}
            onChange={set(name)}
            maxLength={max}
            rows={2}
            data-testid={testId}
          />
        ) : (
          <Input
            {...fieldAria(fid, err, hint)}
            type={type}
            inputMode={type === "tel" ? "tel" : undefined}
            value={fields[name]}
            onChange={set(name)}
            maxLength={type === "date" ? undefined : max}
            {...(type === "date" ? { min: "1900-01-01", max: latestBirthDate() } : {})}
            autoComplete={autoComplete}
            data-testid={testId}
          />
        )}
      </FormField>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="dmp-edit-form">
      <Section title={tEdit("sectionYou")}>
        <div className="grid gap-4 sm:grid-cols-2">
          {Text({ name: "fatherName", label: t("f2"), max: NAME_MAX, testId: "dmp-edit-father" })}
          {Text({ name: "birthDate", label: t("f3"), hint: tEdit("birthHint"), max: 10, type: "date", testId: "dmp-edit-birth" })}
        </div>
        <fieldset className="flex flex-col gap-2" aria-describedby={errors.maritalStatus ? `${id}-marital-error` : undefined}>
          <legend className="mb-1 text-sm font-medium">{t("f3b")}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MARITAL_STATUSES.map((m) => (
              <label key={m} className={tileClass}>
                <input
                  type="radio"
                  name={`${id}-marital`}
                  checked={fields.maritalStatus === m}
                  onChange={() => setFields((f) => ({ ...f, maritalStatus: m }))}
                  className="size-4 shrink-0 accent-primary"
                  data-testid={`dmp-edit-marital-${m}`}
                />
                <span className="min-w-0">{tEnum(`maritalStatus.${m}`)}</span>
              </label>
            ))}
          </div>
          {errors.maritalStatus && (
            <p id={`${id}-marital-error`} className="text-sm text-destructive">
              {tEdit("choose")}
            </p>
          )}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id={`${id}-religion`} label={t("f6")} hint={tEdit("religionHint")} error={errors.religion}>
            <NativeSelect
              {...fieldAria(`${id}-religion`, errors.religion, "hint")}
              value={fields.religion}
              onChange={set("religion")}
              data-testid="dmp-edit-religion"
            >
              <option value="">{tEdit("leaveBlank")}</option>
              {RELIGIONS.map((r) => (
                <option key={r} value={r}>
                  {tEnum(`religion.${r}`)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          {Text({ name: "education", label: t("f6b"), hint: tEdit("optional"), max: EDUCATION_MAX })}
        </div>
      </Section>

      <Section title={tEdit("sectionWork")}>
        <div className="grid gap-4 sm:grid-cols-2">
          {Text({ name: "occupation", label: tEdit("occupation"), max: OCCUPATION_MAX, testId: "dmp-edit-occupation" })}
          {Text({ name: "workplace", label: tEdit("workplace"), hint: tEdit("workplaceHint"), max: WORKPLACE_MAX, testId: "dmp-edit-workplace" })}
          {Text({ name: "email", label: t("f7b"), hint: tEdit("emailHint"), max: EMAIL_MAX, type: "email", autoComplete: "email" })}
        </div>
      </Section>

      <Section title={tEdit("sectionEmergency")} body={tEdit("emergencyBody")}>
        <div className="grid gap-4 sm:grid-cols-2">
          {Text({ name: "emergencyName", label: tEdit("name"), max: NAME_MAX, testId: "dmp-edit-emergency-name" })}
          {Text({ name: "emergencyRelation", label: tEdit("relation"), hint: tEdit("relationHint"), max: RELATION_MAX, testId: "dmp-edit-emergency-relation" })}
          {Text({ name: "emergencyPhone", label: tEdit("mobile"), max: 20, type: "tel", testId: "dmp-edit-emergency-phone" })}
          {Text({ name: "emergencyAddress", label: tEdit("address"), max: SHORT_ADDRESS_MAX, testId: "dmp-edit-emergency-address" })}
        </div>
      </Section>

      <Section title={tEdit("sectionMembers")} body={tEdit("membersBody", { count: householdCount })}>
        {members.length === 0 && <p className="text-sm text-muted-foreground">{tEdit("membersEmpty")}</p>}
        <ol className="flex flex-col gap-3">
          {members.map((m, i) => {
            const e = (k: keyof MemberDraft) => errors[`members.${i}.${k}`];
            const mid = `${id}-m${i}`;
            return (
              <li key={i} className="flex flex-col gap-3 rounded-lg border p-3" data-testid="dmp-edit-member">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{tEdit("memberN", { n: i + 1 })}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setMembers((list) => list.filter((_, j) => j !== i))}
                    data-testid="dmp-edit-member-remove"
                  >
                    <Trash2 aria-hidden />
                    {tEdit("memberRemove")}
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_6rem_minmax(0,1.5fr)_minmax(0,1.5fr)]">
                  <FormField id={`${mid}-name`} label={t("colName")} error={e("name")}>
                    <Input
                      {...fieldAria(`${mid}-name`, e("name"))}
                      value={m.name}
                      onChange={(ev) => setMember(i, "name", ev.target.value)}
                      maxLength={NAME_MAX}
                      data-testid="dmp-edit-member-name"
                    />
                  </FormField>
                  <FormField id={`${mid}-age`} label={t("colAge")} error={e("age")}>
                    <Input
                      {...fieldAria(`${mid}-age`, e("age"))}
                      inputMode="numeric"
                      value={m.age}
                      onChange={(ev) => setMember(i, "age", ev.target.value)}
                      maxLength={3}
                      data-testid="dmp-edit-member-age"
                    />
                  </FormField>
                  <FormField id={`${mid}-occ`} label={t("colOccupation")} error={e("occupation")}>
                    <Input
                      {...fieldAria(`${mid}-occ`, e("occupation"))}
                      value={m.occupation}
                      onChange={(ev) => setMember(i, "occupation", ev.target.value)}
                      maxLength={OCCUPATION_MAX}
                    />
                  </FormField>
                  <FormField id={`${mid}-phone`} label={t("colMobile")} error={e("phone")}>
                    <Input
                      {...fieldAria(`${mid}-phone`, e("phone"))}
                      type="tel"
                      inputMode="tel"
                      value={m.phone}
                      onChange={(ev) => setMember(i, "phone", ev.target.value)}
                      maxLength={20}
                    />
                  </FormField>
                </div>
              </li>
            );
          })}
        </ol>
        {members.length < MEMBERS_MAX && (
          <Button
            type="button"
            variant="outline"
            className="w-fit"
            onClick={() => setMembers((list) => [...list, { name: "", age: "", occupation: "", phone: "" }])}
            data-testid="dmp-edit-member-add"
          >
            <Plus aria-hidden />
            {tEdit("memberAdd")}
          </Button>
        )}
      </Section>

      <Section title={tEdit("sectionWorker")} body={tEdit("helperBody")}>
        <div className="grid gap-4 sm:grid-cols-3">
          {Text({ name: "workerName", label: tEdit("name"), max: NAME_MAX, testId: "dmp-edit-worker-name" })}
          {Text({ name: "workerPhone", label: tEdit("mobile"), max: 20, type: "tel" })}
          {Text({ name: "workerAddress", label: t("permanentAddress"), max: SHORT_ADDRESS_MAX })}
        </div>
      </Section>

      <Section title={tEdit("sectionDriver")}>
        <div className="grid gap-4 sm:grid-cols-3">
          {Text({ name: "driverName", label: tEdit("name"), max: NAME_MAX })}
          {Text({ name: "driverPhone", label: tEdit("mobile"), max: 20, type: "tel" })}
          {Text({ name: "driverAddress", label: t("permanentAddress"), max: SHORT_ADDRESS_MAX })}
        </div>
      </Section>

      <Section title={tEdit("sectionPrevious")} body={tEdit("previousBody")}>
        <div className="grid gap-4 sm:grid-cols-2">
          {Text({ name: "prevLandlordName", label: tEdit("prevLandlord"), max: NAME_MAX, testId: "dmp-edit-prev-landlord" })}
          {Text({ name: "prevLandlordPhone", label: tEdit("mobile"), max: 20, type: "tel" })}
          {Text({ name: "prevAddress", label: tEdit("prevAddress"), max: SHORT_ADDRESS_MAX })}
          {Text({ name: "leaveReason", label: t("f15"), max: REASON_MAX, multiline: true })}
        </div>
      </Section>

      <p className="text-sm text-muted-foreground">{tEdit("privacyNote")}</p>
      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button asChild variant="ghost" disabled={pending}>
          <Link href={`/dashboard/tenancies/${tenancyId}#papers`}>{tCommon("cancel")}</Link>
        </Button>
        <Button type="submit" disabled={pending} data-testid="dmp-edit-save">
          {pending ? tEdit("saving") : tEdit("save")}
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
