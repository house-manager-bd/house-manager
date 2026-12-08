import { Zap } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { AdBillingHints, TenancyRentExtras } from "@/lib/data/rent";
import { formatNumber, formatTaka } from "@/lib/format";
import {
  CHARGE_ORDER,
  formatMonth,
  monthOf,
  monthTotalOf,
  recordableMonths,
  rentChangeMonths,
  rentForMonth,
} from "@/lib/rent";
import { dhakaToday } from "@/lib/validation/request";
import type { RentChargeRow, RentPaymentRow, TenancyInfoRow } from "@/types/database";
import { FormSuccessStatic } from "@/components/ui/success-note";
import { AddBillsForm, DueDayForm, RemoveChargeButton, RentChangeForm } from "./bills-forms";

/** ?done= values after a change on this card. */
const DONE = { bills: "doneBills", billRemoved: "doneRemoved", rent: "doneRent", dueDay: "doneDueDay" } as const;

/**
 * Bills and dues of one tenancy (H4), under the rent ledger on the tenancy
 * page and on My home: the due day, the monthly rent and its changes, and
 * the bills and discounts of each month. The landlord side adds and removes
 * bills, changes the rent and sets the due day here; the tenant reads it.
 */
export function BillsCard({
  info,
  extras,
  payments,
  canEdit,
  done,
  adHints,
}: {
  info: TenancyInfoRow;
  extras: TenancyRentExtras;
  payments: RentPaymentRow[];
  /** The landlord side, not suspended. */
  canEdit: boolean;
  done?: string;
  /** The landlord side: what the ad said about bills. */
  adHints?: AdBillingHints | null;
}) {
  const t = useTranslations("Bills");
  const tEnum = useTranslations("Enums");
  const locale = useLocale();
  const today = dhakaToday();
  const money = (n: number) => formatTaka(n, locale);
  const asTenant = info.my_side === "tenant";
  const active = info.status === "active";
  const tenantName = info.tenant_name?.trim() || t("member");
  const rule = extras.dueRule;
  const doneKey = done && done in DONE ? DONE[done as keyof typeof DONE] : null;

  const lineName = (c: Pick<RentChargeRow, "kind" | "label">) =>
    c.label && (c.kind === "other" || c.kind === "discount")
      ? t("lineLabelled", { kind: tEnum(`chargeKind.${c.kind}`), label: c.label })
      : tEnum(`chargeKind.${c.kind}`);

  // Bills and discounts by month, newest month first, in a fixed order inside a month.
  const byMonth = new Map<string, RentChargeRow[]>();
  for (const c of extras.allCharges) {
    if (c.removed_at) continue;
    const list = byMonth.get(c.for_month) ?? [];
    list.push(c);
    byMonth.set(c.for_month, list);
  }
  const billMonths = [...byMonth.keys()].sort().reverse();
  for (const m of billMonths) {
    byMonth.get(m)!.sort((a, b) => CHARGE_ORDER.indexOf(a.kind) - CHARGE_ORDER.indexOf(b.kind));
  }

  const changes = [...extras.changes].sort((a, b) => (a.from_month < b.from_month ? -1 : 1));
  const addMonths = recordableMonths(info, today).map((m) => ({
    month: m,
    total: monthTotalOf(info.monthly_rent, extras, m),
  }));
  const current = monthOf(today);
  const defaultMonth =
    addMonths.find((m) => m.month === current)?.month ?? addMonths[addMonths.length - 1]?.month ?? "";
  const changeMonths = rentChangeMonths(info.start_date, payments, today).map((m) => ({
    month: m,
    rent: rentForMonth(info.monthly_rent, extras.changes, m),
  }));

  const hints: { label: string; value: string }[] = [];
  if (adHints?.electricity) {
    hints.push({ label: tEnum("chargeKind.electricity"), value: tEnum(`electricity.${adHints.electricity}`) });
  }
  if (adHints?.gas_bill) hints.push({ label: tEnum("chargeKind.gas"), value: tEnum(`gasBill.${adHints.gas_bill}`) });
  if (adHints?.water) hints.push({ label: tEnum("chargeKind.water"), value: tEnum(`water.${adHints.water}`) });
  if (adHints?.service_charge) {
    hints.push({
      label: tEnum("chargeKind.service_charge"),
      value: t("adServiceCharge", { amount: money(adHints.service_charge) }),
    });
  }

  return (
    <section
      id="bills"
      aria-labelledby="bills-title"
      className="flex scroll-mt-24 flex-col gap-5 rounded-xl border bg-card p-5"
      data-testid="bills-card"
    >
      <div className="flex flex-col gap-1">
        <h2 id="bills-title" className="flex items-center gap-2 font-semibold">
          <Zap className="size-5 text-primary" aria-hidden />
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {doneKey && <FormSuccessStatic title={t(doneKey)} />}

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="min-w-0 rounded-lg bg-muted/50 px-3 py-2">
          <dt className="text-xs text-muted-foreground">{t("dueDay")}</dt>
          <dd className="font-medium" data-testid="bills-due-day">
            {rule
              ? t(rule.nextMonth ? "dueNext" : "dueSame", { day: formatNumber(rule.day, locale) })
              : t("dueDefault")}
          </dd>
        </div>
        <div className="min-w-0 rounded-lg bg-muted/50 px-3 py-2">
          <dt className="text-xs text-muted-foreground">{t("rentNow")}</dt>
          <dd className="flex flex-col gap-0.5 font-medium" data-testid="bills-rent">
            <span>{t("rentFromOffer", { rent: money(info.monthly_rent) })}</span>
            {changes.map((c) => (
              <span key={c.from_month} data-testid="bills-rent-change">
                {t("rentChangeLine", { month: formatMonth(c.from_month, locale), rent: money(c.monthly_rent) })}
              </span>
            ))}
          </dd>
        </div>
      </dl>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">{t("billsByMonth")}</h3>
        {billMonths.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="bills-empty">
            {asTenant ? t("noBillsTenant") : t("noBillsLandlord")}
          </p>
        ) : (
          <ul className="flex flex-col gap-3" data-testid="bills-months">
            {billMonths.map((m) => {
              const monthName = formatMonth(m, locale);
              return (
                <li key={m} className="rounded-lg border" data-testid="bills-month-row">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b bg-muted/30 px-3 py-2">
                    <span className="font-medium">{monthName}</span>
                    <span className="text-sm text-muted-foreground whitespace-nowrap tabular-nums">
                      {t("monthTotal", { total: money(monthTotalOf(info.monthly_rent, extras, m)) })}
                    </span>
                  </div>
                  <ul className="divide-y">
                    {byMonth.get(m)!.map((c) => {
                      const amount = c.kind === "discount" ? `− ${money(c.amount)}` : money(c.amount);
                      return (
                        <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm" data-testid="bills-line">
                          <span className="min-w-0 flex-1 break-words">{lineName(c)}</span>
                          <span
                            className={
                              c.kind === "discount"
                                ? "font-medium whitespace-nowrap text-primary tabular-nums"
                                : "font-medium whitespace-nowrap tabular-nums"
                            }
                          >
                            {amount}
                          </span>
                          {canEdit && (
                            <RemoveChargeButton
                              chargeId={c.id}
                              tenancyId={info.id}
                              line={lineName(c)}
                              month={monthName}
                              amount={amount}
                              tenantName={tenantName}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <AddBillsForm
            tenancyId={info.id}
            tenantName={tenantName}
            months={addMonths}
            defaultMonth={defaultMonth}
            adHints={hints}
          />
          {active && <RentChangeForm tenancyId={info.id} tenantName={tenantName} months={changeMonths} />}
          {active && <DueDayForm tenancyId={info.id} tenantName={tenantName} rule={rule} />}
        </div>
      )}
      {canEdit && !active && <p className="text-sm text-muted-foreground">{t("endedNote")}</p>}
      {asTenant && <p className="text-xs text-muted-foreground">{t("tenantNote")}</p>}
    </section>
  );
}
