import { useLocale, useTranslations } from "next-intl";
import { amountInWords } from "@/lib/amount-words";
import { formatDate, formatDateTime, formatNumber, formatTaka } from "@/lib/format";
import { formatMonth, formatReceiptNo } from "@/lib/rent";
import type { RentReceiptInfoRow } from "@/types/database";

/**
 * One rent receipt (H2), laid out like a page of a printed receipt book, in
 * the page's language. Section 13 of the Premises Rent Control Act 1991 asks
 * the landlord for a receipt for every payment; House Manager keeps the
 * counterfoil. A voided receipt shows its stamp and the reason. Prints on
 * its own (the page hides everything else when printing). The print: classes
 * keep the wide, compact layout whatever the printer's page width: Safari on
 * a phone prints at about 545px, below the sm breakpoint, and the stacked
 * phone layout needed two A4 pages.
 */
export function ReceiptView({ info, area }: { info: RentReceiptInfoRow; area: string }) {
  const t = useTranslations("Receipt");
  const tEnum = useTranslations("Enums");
  const locale = useLocale();
  const void_ = Boolean(info.voided_at);
  const member = t("member");
  const tenant = info.tenant_name.trim() || member;
  const landlord = info.landlord_name.trim() || member;
  const receivedBy = info.received_by_name.trim() || member;
  const address = [
    t("unit", { label: info.unit_label }),
    info.floor_no !== null ? t("floor", { floor: formatNumber(info.floor_no, locale) }) : null,
    info.building_name,
    info.house_no,
    info.road_address,
    area,
  ]
    .filter(Boolean)
    .join(", ");
  const purpose =
    info.kind === "advance" ? t("forAdvance") : t("forMonth", { month: formatMonth(info.for_month ?? "", locale) });

  const rows: { label: string; value: string; strong?: boolean; testId?: string }[] = [
    { label: t("receivedFrom"), value: tenant, testId: "receipt-tenant" },
    { label: t("purpose"), value: purpose, testId: "receipt-purpose" },
    { label: t("amount"), value: formatTaka(info.amount, locale), strong: true, testId: "receipt-amount" },
    { label: t("inWords"), value: amountInWords(info.amount, locale), testId: "receipt-words" },
    {
      label: t("method"),
      value: info.reference
        ? t("methodWithRef", { method: tEnum(`paymentMethod.${info.method}`), reference: info.reference })
        : tEnum(`paymentMethod.${info.method}`),
    },
    { label: t("monthlyRent"), value: formatTaka(info.monthly_rent, locale) },
  ];

  return (
    <article
      aria-labelledby="receipt-title"
      className="relative mx-auto flex w-full max-w-2xl flex-col gap-5 overflow-hidden rounded-xl border-2 border-primary/50 bg-white p-5 text-slate-900 shadow-sm sm:p-8 print:max-w-none print:break-inside-avoid print:gap-3 print:rounded-none print:border print:p-5 print:text-[13px] print:shadow-none"
      data-testid="receipt"
    >
      {void_ && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center select-none"
        >
          <span className="-rotate-12 rounded-lg border-4 border-red-600/60 px-6 py-2 text-5xl font-black tracking-widest text-red-600/50 uppercase sm:text-7xl">
            {t("voidStamp")}
          </span>
        </div>
      )}

      <header className="flex flex-col gap-3 border-b-2 border-dashed border-slate-300 pb-4 sm:flex-row sm:items-start sm:justify-between print:flex-row print:items-start print:justify-between print:pb-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm font-semibold text-primary">{t("appName")}</p>
          <h2 id="receipt-title" className="text-2xl font-bold sm:text-3xl print:text-2xl">
            {t("title")}
          </h2>
          <p className="text-xs text-slate-600">{t("legalLine")}</p>
        </div>
        <dl className="flex shrink-0 flex-col gap-1 text-sm sm:items-end sm:text-right print:items-end print:text-right">
          <div className="flex gap-2 sm:flex-col sm:gap-0 print:flex-col print:gap-0">
            <dt className="text-slate-600">{t("number")}</dt>
            <dd className="text-lg font-bold tabular-nums" data-testid="receipt-no">
              {formatReceiptNo(info.receipt_no, locale)}
            </dd>
          </div>
          <div className="flex gap-2 sm:flex-col sm:gap-0 print:flex-col print:gap-0">
            <dt className="text-slate-600">{t("paidOn")}</dt>
            <dd className="font-medium">{formatDate(info.paid_on, locale)}</dd>
          </div>
        </dl>
      </header>

      <div className="flex flex-col gap-1">
        <p className="text-xs text-slate-600">{t("property")}</p>
        <p className="font-medium break-words">{address}</p>
      </div>

      <dl className="flex flex-col divide-y divide-dotted divide-slate-300 border-y border-dotted border-slate-300">
        {rows.map((r) => (
          <div key={r.label} className="grid gap-1 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4 print:grid-cols-[9.5rem_minmax(0,1fr)] print:gap-3 print:py-1.5">
            <dt className="text-sm text-slate-600 print:text-[12px]">{r.label}</dt>
            <dd
              className={r.strong ? "text-2xl font-bold tabular-nums print:text-xl" : "font-medium break-words"}
              data-testid={r.testId}
            >
              {r.value}
            </dd>
          </div>
        ))}
      </dl>

      {void_ && (
        <div className="relative rounded-lg border border-red-300 bg-red-50 p-3 text-sm print:p-2" data-testid="receipt-void">
          <p className="font-semibold text-red-700">
            {t("voidTitle", { moment: formatDateTime(info.voided_at ?? "", locale) })}
          </p>
          <p className="break-words whitespace-pre-line">{info.void_reason}</p>
          {info.voided_by_name && <p className="mt-1 text-xs text-slate-600">{t("voidBy", { name: info.voided_by_name })}</p>}
        </div>
      )}

      <div className="grid gap-6 pt-2 sm:grid-cols-2 print:grid-cols-2 print:pt-1">
        <div className="flex flex-col gap-1 text-sm">
          <p className="text-slate-600">{t("receivedBy")}</p>
          <p className="font-semibold break-words">{receivedBy}</p>
          {landlord !== receivedBy && <p className="text-xs text-slate-600">{t("forLandlord", { name: landlord })}</p>}
        </div>
        <div className="flex flex-col justify-end gap-1 text-sm">
          <div className="h-10 border-b border-slate-400 print:h-8" />
          <p className="text-slate-600">{t("signature")}</p>
        </div>
      </div>

      <footer className="flex flex-col gap-1 border-t border-slate-200 pt-3 text-xs text-slate-600 print:pt-2 print:text-[11px]">
        <p>{t("recordedLine", { moment: formatDateTime(info.created_at, locale), name: receivedBy })}</p>
        <p>{t("counterfoilLine")}</p>
      </footer>
    </article>
  );
}
