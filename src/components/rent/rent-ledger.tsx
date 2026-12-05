import { BookOpenText, ChevronRight, ReceiptText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatDate, formatTaka } from "@/lib/format";
import { buildRentLedger, formatMonth, formatReceiptNo, type LedgerMonthState } from "@/lib/rent";
import { dhakaToday } from "@/lib/validation/request";
import { cn } from "@/lib/utils";
import type { RentPaymentRow, TenancyInfoRow } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { RecordPaymentForm } from "./record-payment-form";

/**
 * The rent ledger of one tenancy (H2), under "Rent and terms" on the
 * tenancy page and on My home: what is due, paid and still due, one row per
 * month from the start date, the advance, and every receipt. The landlord
 * side records payments here; each one becomes a numbered receipt.
 */
export function RentLedger({
  info,
  payments,
  canRecord,
}: {
  info: TenancyInfoRow;
  payments: RentPaymentRow[];
  /** The landlord side, not suspended. */
  canRecord: boolean;
}) {
  const t = useTranslations("Rent");
  const tEnum = useTranslations("Enums");
  const locale = useLocale();
  const today = dhakaToday();
  const ledger = buildRentLedger(info, payments, today);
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
        <p className="text-sm text-muted-foreground">{t("ledgerSubtitle")}</p>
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
                  {t("colRent")}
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
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StateBadge state={m.state} ahead={m.ahead} />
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
                        {p.kind === "advance" ? t("forAdvance") : t("forMonth", { month: formatMonth(p.for_month ?? "", locale) })}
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

function StateBadge({ state, ahead }: { state: LedgerMonthState; ahead: boolean }) {
  const t = useTranslations("Rent");
  if (state === "paid") return <Badge variant="success">{ahead ? t("statePaidAhead") : t("statePaid")}</Badge>;
  if (state === "part") return <Badge variant="warning">{t("statePart")}</Badge>;
  if (state === "overdue") return <Badge className="bg-destructive/10 text-destructive">{t("stateOverdue")}</Badge>;
  return <Badge variant="outline">{t("stateDue")}</Badge>;
}
