import type { Metadata } from "next";
import { ArrowLeft, Languages } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth";
import { areaLabel, getLocationTree } from "@/lib/data/locations";
import { getRequestNewestUnread } from "@/lib/data/notifications";
import { getRentReceiptInfo } from "@/lib/data/rent";
import { formatReceiptNo } from "@/lib/rent";
import { Button } from "@/components/ui/button";
import { FormSuccessStatic } from "@/components/ui/success-note";
import { MarkRequestNotificationsRead } from "@/components/notifications/mark-request-read";
import { PrintButton } from "@/components/rent/print-button";
import { ReceiptView } from "@/components/rent/receipt-view";
import { VoidReceiptForm } from "@/components/rent/void-receipt-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Receipt");
  return { title: t("pageTitle"), robots: { index: false } };
}

/**
 * One rent receipt (H2), print-ready, for the tenancy's tenant and its
 * landlord side only (everybody else, admins included, gets "page not
 * found": it shows the address). The landlord side voids a wrong one here.
 */
export default async function ReceiptPage({ params, searchParams }: PageProps<"/[locale]/dashboard/receipts/[receiptId]">) {
  const [{ receiptId }, { done }] = await Promise.all([params, searchParams]);
  const [t, locale, user, tree, info] = await Promise.all([
    getTranslations("Receipt"),
    getLocale(),
    getCurrentUser(),
    getLocationTree(),
    getRentReceiptInfo(receiptId),
  ]);
  if (!user || !info) notFound();
  // The tenant arrives from the rent_received notification (or its email);
  // it carries the tenancy's request, so opening the receipt marks it read.
  const newestUnread = info.my_side === "tenant" ? await getRequestNewestUnread(info.request_id) : null;
  const other = locale === "bn" ? "en" : "bn";
  const voided = Boolean(info.voided_at);

  return (
    <div className="flex flex-col gap-6">
      {newestUnread && <MarkRequestNotificationsRead requestId={info.request_id} newest={newestUnread} />}

      <div className="flex flex-col gap-3 print:hidden">
        <Link
          href={`/dashboard/tenancies/${info.tenancy_id}#rent`}
          className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t("back")}
        </Link>
        <h1 className="sr-only">{t("pageTitle")}</h1>
        {done === "recorded" && !voided && (
          <FormSuccessStatic
            title={t("doneRecorded", { no: formatReceiptNo(info.receipt_no, locale) })}
            body={info.my_side === "landlord" ? t("doneRecordedBody") : undefined}
          />
        )}
        {done === "voided" && voided && <FormSuccessStatic title={t("doneVoided")} body={t("doneVoidedBody")} />}
        <div className="flex flex-wrap items-center gap-2">
          <PrintButton />
          {/* Each label is written in the language it switches to, as the header's language button. */}
          <Button asChild variant="outline">
            <Link href={`/dashboard/receipts/${info.id}`} locale={other} lang={other}>
              <Languages aria-hidden />
              {other === "en" ? "Receipt in English" : "বাংলায় রশিদ"}
            </Link>
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t("printHint")}</p>
      </div>

      <ReceiptView info={info} area={areaLabel(tree, info.area_id, locale)} />

      {info.can_void && (
        <div className="print:hidden">
          <VoidReceiptForm receiptId={info.id} receiptNo={formatReceiptNo(info.receipt_no, locale)} />
        </div>
      )}
      {info.my_side === "tenant" && !voided && (
        <p className="text-sm text-muted-foreground print:hidden">{t("tenantNote")}</p>
      )}
    </div>
  );
}
