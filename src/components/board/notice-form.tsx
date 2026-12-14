"use client";

import { Send } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import type { ErrorKey } from "@/lib/actions/result";
import { postNotice, postRentNotice } from "@/lib/actions/board";
import {
  CUT_MAX_HOURS,
  NOTICE_BODY_MAX,
  NOTICE_BODY_MIN,
  NOTICE_FORM_KINDS,
  NOTICE_NOTE_MAX,
  NOTICE_TITLE_MAX,
  NOTICE_TITLE_MIN,
  addDays,
  daysBetween,
  dhakaMoment,
  isCutKind,
  rentNoticeMonths,
} from "@/lib/board";
import { formatTaka } from "@/lib/format";
import { toAsciiDigits } from "@/lib/phone";
import { formatMonth } from "@/lib/rent";
import { cn } from "@/lib/utils";
import type { NoticeFormTenancyRow, NoticeKind } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";
import { NOTICE_ICON } from "./board-look";

/** "১৮,০০০" or "18000" as a whole number; null when empty; NaN when not a number. */
function parseAmount(text: string) {
  const clean = toAsciiDigits(text).replace(/[,\s]/g, "");
  if (clean === "") return null;
  return /^\d+$/.test(clean) ? Number(clean) : Number.NaN;
}

const tile =
  "flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 text-sm transition-colors hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50";

/**
 * H6: the landlord side's notice form for one building. A general notice
 * (title and text), a water, power or gas cut (from and to, Dhaka time, an
 * optional note) to all tenants or chosen units, or a rent change for one
 * tenancy (new rent from a coming month, which also changes the rent on
 * Bills and dues). The database checks everything again and tells the
 * tenants.
 */
export function NoticeForm({
  buildingId,
  tenancies,
  initialKind,
  initialTenancy,
  today,
}: {
  buildingId: string;
  /** The building's active tenancies (at least one). */
  tenancies: NoticeFormTenancyRow[];
  initialKind: NoticeKind;
  initialTenancy: string | null;
  /** Today in Dhaka (YYYY-MM-DD), from the server. */
  today: string;
}) {
  const t = useTranslations("NoticeForm");
  const tEnum = useTranslations("Enums");
  const tErrors = useTranslations("Errors");
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const tomorrow = addDays(today, 1);

  const [kind, setKind] = useState<NoticeKind>(initialKind);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [startDate, setStartDate] = useState(tomorrow);
  const [startTime, setStartTime] = useState("10:00");
  const [endDate, setEndDate] = useState(tomorrow);
  const [endTime, setEndTime] = useState("14:00");
  const [audience, setAudience] = useState<"building" | "units">("building");
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [tenancyId, setTenancyId] = useState(initialTenancy ?? tenancies[0]?.tenancy_id ?? "");
  const [rent, setRent] = useState("");
  const [month, setMonth] = useState("");
  const [errors, setErrors] = useState<Record<string, ErrorKey>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  // One row per unit (a unit can hold several tenancies: mess rooms).
  const units = useMemo(() => {
    const seen = new Map<string, { id: string; label: string; names: string[] }>();
    for (const x of tenancies) {
      const u = seen.get(x.unit_id) ?? { id: x.unit_id, label: x.unit_label, names: [] };
      u.names.push(x.tenant_name?.trim() || t("member"));
      seen.set(x.unit_id, u);
    }
    return [...seen.values()];
  }, [tenancies, t]);
  const tenantCount = new Set(tenancies.map((x) => x.tenancy_id)).size;
  const reached =
    audience === "building"
      ? tenantCount
      : tenancies.filter((x) => unitIds.includes(x.unit_id)).length;

  const tenancy = tenancies.find((x) => x.tenancy_id === tenancyId) ?? null;
  const months = tenancy ? rentNoticeMonths(tenancy, today) : [];
  const chosenMonth = months.includes(month) ? month : (months[0] ?? "");
  const daysGiven = chosenMonth ? daysBetween(today, chosenMonth) : 0;
  const agreed = tenancy?.rent_notice_days ?? null;
  const tooShort = agreed !== null && chosenMonth !== "" && daysGiven < agreed;

  const cut = isCutKind(kind);
  const isRent = kind === "rent_change";

  function changeKind(next: NoticeKind) {
    setKind(next);
    setErrors({});
    setError(null);
  }

  function clearError(key: string) {
    setErrors((e) => {
      const next = { ...e };
      delete next[key];
      return next;
    });
  }

  function toggleUnit(unitId: string, on: boolean) {
    setUnitIds((ids) => (on ? [...ids, unitId] : ids.filter((x) => x !== unitId)));
    clearError("unitIds");
  }

  function check(): Record<string, ErrorKey> {
    const e: Record<string, ErrorKey> = {};
    if (kind === "general") {
      const ti = title.trim();
      const bo = body.trim();
      if (!ti) e.title = "required";
      else if (ti.length < NOTICE_TITLE_MIN) e.title = "textTooShort";
      if (!bo) e.body = "required";
      else if (bo.length < NOTICE_BODY_MIN) e.body = "textTooShort";
    }
    if (cut) {
      if (!startDate || !startTime) e.startDate = "required";
      if (!endDate || !endTime) e.endDate = "required";
      if (!e.startDate && !e.endDate) {
        const s = new Date(dhakaMoment(startDate, startTime)).getTime();
        const en = new Date(dhakaMoment(endDate, endTime)).getTime();
        if (!(en > s) || en - s > CUT_MAX_HOURS * 3_600_000) e.endDate = "noticeTimeInvalid";
        else if (en <= Date.now()) e.endDate = "noticeTimeOver";
      }
    }
    if (!isRent && audience === "units" && unitIds.length === 0) e.unitIds = "noticeUnitsRequired";
    if (isRent) {
      const n = parseAmount(rent);
      if (n === null) e.rent = "required";
      else if (Number.isNaN(n)) e.rent = "numberInvalid";
      else if (n < 500 || n > 10_000_000) e.rent = "numberRange";
      if (!chosenMonth) e.month = "monthInvalid";
      else if (tooShort) e.month = "noticeTooShort";
    }
    return e;
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const found = check();
    setErrors(found);
    if (Object.keys(found).length) {
      const first = document.getElementById(`${id}-${Object.keys(found)[0]}`);
      first?.focus();
      return;
    }
    startTransition(async () => {
      const result = isRent
        ? await postRentNotice({
            tenancyId,
            fromMonth: chosenMonth,
            rent: parseAmount(rent) as number,
            note: body,
          })
        : await postNotice({
            buildingId,
            kind: kind as Exclude<NoticeKind, "rent_change">,
            title,
            body,
            startDate,
            startTime,
            endDate,
            endTime,
            audience,
            unitIds: audience === "units" ? unitIds : [],
          });
      if (!result.ok) {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length) {
          const fe = { ...result.fieldErrors };
          if (fe.note) fe.body = fe.note;
          if (fe.fromMonth) fe.month = fe.fromMonth;
          setErrors(fe);
        } else if (result.error === "noticeTooShort" || result.error === "rentChangePaid" || result.error === "monthInvalid") {
          setErrors({ month: result.error });
        } else if (result.error === "rentUnchanged") {
          setErrors({ rent: result.error });
        } else if (result.error === "noticeTimeInvalid") {
          setErrors({ endDate: result.error });
        } else {
          setError(result.error);
        }
        if (["rentChangePaid", "tenancyChanged", "noticeNoTenants"].includes(result.error)) router.refresh();
        return;
      }
      router.replace(`/dashboard/notices/${result.data.id}?done=${isRent ? "rent" : "posted"}`);
    });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-6 rounded-xl border bg-card p-5"
      data-testid="notice-form"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t("kindLegend")}</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {NOTICE_FORM_KINDS.map((k) => {
            const Icon = NOTICE_ICON[k];
            return (
              <label key={k} className={tile}>
                <input
                  type="radio"
                  name={`${id}-kind`}
                  value={k}
                  checked={kind === k}
                  onChange={() => changeKind(k)}
                  disabled={pending}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                  data-testid={`notice-kind-${k}`}
                />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    {tEnum(`noticeKind.${k}`)}
                  </span>
                  <span className="text-xs text-muted-foreground">{t(`kindHint.${k}`)}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {kind === "general" && (
        <>
          <FormField id={`${id}-title`} label={t("title")} error={errors.title} hint={t("titleHint", { min: NOTICE_TITLE_MIN, max: NOTICE_TITLE_MAX })}>
            <Input
              {...fieldAria(`${id}-title`, errors.title, "hint")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={NOTICE_TITLE_MAX}
              placeholder={t("titlePlaceholder")}
              disabled={pending}
              data-testid="notice-title"
            />
          </FormField>
          <FormField id={`${id}-body`} label={t("body")} error={errors.body} hint={t("bodyHint", { min: NOTICE_BODY_MIN, max: NOTICE_BODY_MAX })}>
            <Textarea
              {...fieldAria(`${id}-body`, errors.body, "hint")}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={NOTICE_BODY_MAX}
              rows={5}
              placeholder={t("bodyPlaceholder")}
              disabled={pending}
              data-testid="notice-body"
            />
          </FormField>
        </>
      )}

      {cut && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">{t("whenLegend")}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2 rounded-lg border p-3">
              <span className="text-sm font-medium">{t("startsLabel")}</span>
              <div className="grid grid-cols-2 gap-2">
                <FormField id={`${id}-startDate`} label={t("date")} error={errors.startDate}>
                  <Input
                    {...fieldAria(`${id}-startDate`, errors.startDate)}
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    disabled={pending}
                    data-testid="notice-start-date"
                  />
                </FormField>
                <FormField id={`${id}-startTime`} label={t("time")}>
                  <Input
                    id={`${id}-startTime`}
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    disabled={pending}
                    data-testid="notice-start-time"
                  />
                </FormField>
              </div>
            </div>
            <div className="flex flex-col gap-2 rounded-lg border p-3">
              <span className="text-sm font-medium">{t("endsLabel")}</span>
              <div className="grid grid-cols-2 gap-2">
                <FormField id={`${id}-endDate`} label={t("date")} error={errors.endDate}>
                  <Input
                    {...fieldAria(`${id}-endDate`, errors.endDate)}
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    disabled={pending}
                    data-testid="notice-end-date"
                  />
                </FormField>
                <FormField id={`${id}-endTime`} label={t("time")}>
                  <Input
                    id={`${id}-endTime`}
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    disabled={pending}
                    data-testid="notice-end-time"
                  />
                </FormField>
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t("cutHint", { hours: CUT_MAX_HOURS })}</p>
        </fieldset>
      )}

      {isRent && (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">{t("tenancyLegend")}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {tenancies.map((x) => (
                <label key={x.tenancy_id} className={tile}>
                  <input
                    type="radio"
                    name={`${id}-tenancy`}
                    value={x.tenancy_id}
                    checked={tenancyId === x.tenancy_id}
                    onChange={() => {
                      setTenancyId(x.tenancy_id);
                      setMonth("");
                      setErrors({});
                    }}
                    disabled={pending}
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                    data-testid="notice-tenancy"
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium break-words">
                      {t("unitRow", { unit: x.unit_label, name: x.tenant_name?.trim() || t("member") })}
                    </span>
                    <span className="text-xs text-muted-foreground">{t("rentNow", { rent: formatTaka(x.rent_now, locale) })}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {months.length === 0 ? (
            <p className="rounded-lg border border-accent/50 bg-accent/5 p-3 text-sm" data-testid="notice-no-months">
              {t("noMonths")}
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id={`${id}-rent`} label={t("newRent")} error={errors.rent}>
                <Input
                  {...fieldAria(`${id}-rent`, errors.rent)}
                  inputMode="numeric"
                  autoComplete="off"
                  value={rent}
                  onChange={(e) => setRent(e.target.value)}
                  disabled={pending}
                  data-testid="notice-rent"
                />
              </FormField>
              <FormField id={`${id}-month`} label={t("fromMonth")} error={errors.month} hint={t("fromMonthHint")}>
                <NativeSelect
                  {...fieldAria(`${id}-month`, errors.month, "hint")}
                  value={chosenMonth}
                  onChange={(e) => {
                    setMonth(e.target.value);
                    clearError("month");
                  }}
                  disabled={pending}
                  data-testid="notice-month"
                >
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {formatMonth(m, locale)}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            </div>
          )}
          {chosenMonth && (
            <div
              className={cn(
                "flex flex-col gap-1 rounded-lg border p-3 text-sm",
                tooShort ? "border-destructive/40 bg-destructive/5" : "border-primary/30 bg-primary/5",
              )}
              data-testid="notice-days"
            >
              <span>{t("daysGiven", { days: daysGiven })}</span>
              {agreed !== null ? (
                <span className={cn(tooShort && "font-medium text-destructive")}>
                  {tooShort ? t("tooShortNote", { days: agreed }) : t("agreedDays", { days: agreed })}
                </span>
              ) : (
                <span className="text-muted-foreground">{t("noAgreedDays")}</span>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {t("rentNote")}{" "}
            <Link href="/rights" className="underline underline-offset-2 hover:text-foreground">
              {t("rightsLink")}
            </Link>
          </p>
        </>
      )}

      {(cut || isRent) && (
        <FormField id={`${id}-body`} label={t("note")} error={errors.body} hint={t("noteHint", { max: NOTICE_NOTE_MAX })}>
          <Textarea
            {...fieldAria(`${id}-body`, errors.body, "hint")}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={NOTICE_NOTE_MAX}
            rows={3}
            placeholder={isRent ? t("rentNotePlaceholder") : t("notePlaceholder")}
            disabled={pending}
            data-testid="notice-note"
          />
        </FormField>
      )}

      {!isRent && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t("audienceLegend")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={tile}>
              <input
                type="radio"
                name={`${id}-audience`}
                checked={audience === "building"}
                onChange={() => setAudience("building")}
                disabled={pending}
                className="mt-0.5 size-4 shrink-0 accent-primary"
                data-testid="notice-audience-building"
              />
              <span className="font-medium">{t("audienceAll", { count: tenantCount })}</span>
            </label>
            <label className={tile}>
              <input
                type="radio"
                name={`${id}-audience`}
                checked={audience === "units"}
                onChange={() => setAudience("units")}
                disabled={pending}
                className="mt-0.5 size-4 shrink-0 accent-primary"
                data-testid="notice-audience-units"
              />
              <span className="font-medium">{t("audienceUnits")}</span>
            </label>
          </div>
          {audience === "units" && (
            <div className="flex flex-col gap-2" id={`${id}-unitIds`} tabIndex={-1}>
              <div className="grid gap-2 sm:grid-cols-2">
                {units.map((u) => (
                  <label key={u.id} className={tile}>
                    <input
                      type="checkbox"
                      checked={unitIds.includes(u.id)}
                      onChange={(e) => toggleUnit(u.id, e.target.checked)}
                      disabled={pending}
                      className="mt-0.5 size-4 shrink-0 accent-primary"
                      data-testid="notice-unit"
                    />
                    <span className="min-w-0 break-words">{t("unitRow", { unit: u.label, name: u.names.join(", ") })}</span>
                  </label>
                ))}
              </div>
              {errors.unitIds && <p className="text-sm text-destructive">{tErrors(errors.unitIds)}</p>}
            </div>
          )}
        </fieldset>
      )}

      <p className="text-sm text-muted-foreground" data-testid="notice-reach">
        {isRent ? t("tellsTenant") : t("tellsWho", { count: reached })}
      </p>
      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="submit" disabled={pending || (isRent && months.length === 0)} data-testid="notice-submit">
          <Send aria-hidden />
          {pending ? t("posting") : isRent ? t("submitRent") : t("submit")}
        </Button>
      </div>
    </form>
  );
}
