import { BookOpenText, ChevronRight, ReceiptText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatDate, formatNumber, formatTaka } from "@/lib/format";
import { buildRentLedger, formatMonth, formatReceiptNo, type LedgerExtras, type LedgerMonth } from "@/lib/rent";
import { dhakaToday } from "@/lib/validation/request";
import { cn } from "@/lib/utils";
import type { RentPaymentRow, TenancyInfoRow } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { RecordPaymentForm } from "./record-payment-form";

/**
 * The rent ledger of one tenancy (H2), under "Rent and terms" on the
 * tenancy page and on My home: what is due, paid and still due, one row per
 * month from the start date, the advance, and every receipt. The landlord
 * side records payments here; each one becomes a numbered receipt. Since H4
 * each month's total includes its bills and discounts and any rent change,
 * and the due day can be an agreed one.
 */
export function RentLedger({
  info,
  payments,
  canRecord,
  extras,
}: {
  info: TenancyInfoRow;
  payments: RentPaymentRow[];
  /** The landlord side, not suspended. */
  canRecord: boolean;
  /** H4: the tenancy's bills, rent changes and due day. */
  extras?: LedgerExtras;
}) {
  const t = useTranslations("Rent");
  const tEnum = useTranslations("Enums");
  const locale = useLocale();
  const today = dhakaToday();
  const ledger = buildRentLedger(info, payments, today, extras);
  const rule = extras?.dueRule ?? null;
  const asTenant = info.my_side === "tenant";
  const tenantName = info.tenant_name?.trim() || t("member");
  const money = (n: number) => formatTaka(n, locale);

  return (
    <section
      id="rent"
      aria-labelledby="rent-ledger"
      className="flex scroll-mt-24 flex-col gap-5 rounded-xl border bg-card p-5"
      data-testid="rent-ledger"
    >
      <div className="flex flex-col gap-1">
        <h2 id="rent-ledger" className="flex items-center gap-2 font-semibold">
          <BookOpenText className="size-5 text-primary" aria-hidden />
          {t("ledgerTitle")}
        </h2>
        <p className="text-sm text-muted-foreground" data-testid="rent-due-rule">
          {t("ledgerSubtitle")}{" "}
          {rule
            ? t(rule.nextMonth ? "dueRuleNext" : "dueRuleSame", { day: formatNumber(rule.day, locale) })
            : t("dueRuleDefault")}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <SummaryItem label={t("sumDue")} value={money(ledger.rentDue)} />
        <SummaryItem label={t("sumPaid")} value={money(ledger.rentPaid)} />
        <SummaryItem
          label={t("sumLeft")}
          value={money(ledger.rentLeft)}
          tone={ledger.overdue > 0 ? "bad" : ledger.rentLeft > 0 ? "warn" : "good"}
          testId="rent-left"
        />
        <SummaryItem
          label={t("sumAdvance")}
          value={
            ledger.advance.agreed > 0
              ? t("advanceValue", { paid: money(ledger.advance.paid), agreed: money(ledger.advance.agreed) })
              : t("noAdvance")
          }
        />
      </dl>

      {(ledger.overdue > 0 || ledger.paidAhead > 0 || ledger.startsLater) && (
        <ul className="flex flex-col gap-1 text-sm">
          {ledger.overdue > 0 && (
            <li className="font-medium text-destructive">{t("overdueLine", { amount: money(ledger.overdue) })}</li>
          )}
          {ledger.paidAhead > 0 && <li>{t("aheadLine", { amount: money(ledger.paidAhead) })}</li>}
          {ledger.startsLater && (
            <li className="text-muted-foreground">
              {t("startsLater", { month: formatMonth(info.start_date, locale) })}
            </li>
          )}
        </ul>
      )}

      {ledger.months.length > 0 && (
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full text-sm" data-testid="rent-months">
            <caption className="sr-only">{t("monthsCaption")}</caption>
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-2 font-medium">
                  {t("colMonth")}
                </th>
                <th scope="col" className="hidden py-2 pr-2 text-right font-medium sm:table-cell">
                  {t("colDue")}
                </th>
                <th scope="col" className="py-2 pr-2 text-right font-medium">
                  {t("colPaid")}
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  {t("colLeft")}
                </th>
              </tr>
            </thead>
            <tbody>
              {ledger.months.map((m) => (
                <tr key={m.month} className="border-b last:border-b-0 align-top" data-testid="rent-month-row">
                  <th scope="row" className="py-2.5 pr-2 text-left font-normal">
                    <span className="block font-medium">{formatMonth(m.month, locale)}</span>
                    {(m.bills > 0 || m.discount > 0 || m.rent !== info.monthly_rent) && (
                      <span className="mt-0.5 block text-xs text-muted-foreground" data-testid="rent-month-breakdown">
                        {t("monthBreakdown", {
                          rent: money(m.rent),
                          bills: m.bills > 0 ? money(m.bills) : "none",
                          discount: m.discount > 0 ? money(m.discount) : "none",
                        })}
                      </span>
                    )}
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StateBadge month={m} />
                      {m.left > 0 && (
                        <span className="text-xs text-muted-foreground">
                          {t("dueBy", { date: formatDate(m.dueBy, locale) })}
                        </span>
                      )}
                    </span>
                  </th>
                  <td className="hidden py-2.5 pr-2 text-right whitespace-nowrap tabular-nums sm:table-cell">{money(m.due)}</td>
                  <td className="py-2.5 pr-2 text-right whitespace-nowrap tabular-nums">{money(m.paid)}</td>
                  <td className={cn("py-2.5 text-right whitespace-nowrap tabular-nums", m.state === "overdue" && "font-medium text-destructive")}>
                    {money(m.left)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canRecord && (
        <RecordPaymentForm
          // The form picks its month and amount when it mounts. Since H4 the
          // page can change without leaving it (a bill added or removed, a
          // rent change), so a new key for every change in what is still due
          // starts the form afresh with the right month and amount.
          key={`${ledger.openMonths.map((m) => `${m.month}:${m.left}`).join(",")}|${ledger.advance.left}`}
          tenancyId={info.id}
          tenantName={tenantName}
          openMonths={ledger.openMonths}
          advanceLeft={ledger.advance.left}
          startDate={info.start_date}
          createdAt={info.created_at}
        />
      )}

      <div className="flex flex-col gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <ReceiptText className="size-4 text-muted-foreground" aria-hidden />
          {t("receiptsTitle", { count: payments.length })}
        </h3>
        {payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{asTenant ? t("noReceiptsTenant") : t("noReceiptsLandlord")}</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border" data-testid="rent-receipts">
            {payments.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/dashboard/receipts/${p.id}`}
                  className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60"
                  data-testid="rent-receipt-row"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={cn("font-medium whitespace-nowrap tabular-nums", p.voided_at && "text-muted-foreground line-through")}>
                        {money(p.amount)}
                      </span>
                      <span className="text-sm">
                        {p.kind === "advance"
                          ? t("forAdvance")
                          : (p.month_lines?.length ?? 0) > 1
                            ? t("forMonthBills", { month: formatMonth(p.for_month ?? "", locale) })
                            : t("forMonth", { month: formatMonth(p.for_month ?? "", locale) })}
                      </span>
                      {p.voided_at && <Badge className="bg-destructive/10 text-destructive">{t("void")}</Badge>}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t("receiptLine", {
                        no: formatReceiptNo(p.receipt_no, locale),
                        date: formatDate(p.paid_on, locale),
                        method: tEnum(`paymentMethod.${p.method}`),
                      })}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {asTenant && (
        <p className="text-xs text-muted-foreground">
          {t("tenantNote")}{" "}
          <Link href="/rights#receipts" className="underline underline-offset-2 hover:text-foreground">
            {t("rightsLink")}
          </Link>
        </p>
      )}
    </section>
  );
}

function SummaryItem({
  label,
  value,
  tone,
  testId,
}: {
  label: string;
  value: string;
  tone?: "good" | "warn" | "bad";
  testId?: string;
}) {
  return (
    <div className="min-w-0 rounded-lg bg-muted/50 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "font-semibold break-words tabular-nums",
          tone === "bad" && "text-destructive",
          tone === "warn" && "text-amber-800",
          tone === "good" && "text-primary",
        )}
        data-testid={testId}
      >
        {value}
      </dd>
    </div>
  );
}

function StateBadge({ month }: { month: LedgerMonth }) {
  const t = useTranslations("Rent");
  const { state, ahead } = month;
  // H4: a month whose discount took everything off.
  if (month.due === 0 && month.paid === 0) return <Badge variant="muted">{t("stateWaived")}</Badge>;
  if (state === "paid") return <Badge variant="success">{ahead ? t("statePaidAhead") : t("statePaid")}</Badge>;
  if (state === "part") return <Badge variant="warning">{t("statePart")}</Badge>;
  if (state === "overdue") return <Badge className="bg-destructive/10 text-destructive">{t("stateOverdue")}</Badge>;
  return <Badge variant="outline">{t("stateDue")}</Badge>;
}
