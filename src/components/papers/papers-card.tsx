import { FileSignature, FileText, Pencil, Printer } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { dhakaDay, formatDate } from "@/lib/format";
import { wasChanged } from "@/lib/papers";
import type { TenancyPapersRow } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/**
 * H5: the tenancy's two papers on the tenancy page (and My home): the DMP
 * tenant form, which the tenant fills in, and the rental agreement, which
 * the landlord side prepares. Each opens a print-ready page; both sides can
 * print both. Anchor #papers (the tenancy_papers notification opens it).
 */
export function PapersCard({
  tenancyId,
  papers,
  asTenant,
  ended,
  tenantName,
  landlordName,
}: {
  tenancyId: string;
  papers: TenancyPapersRow;
  asTenant: boolean;
  ended: boolean;
  tenantName: string;
  landlordName: string;
}) {
  const t = useTranslations("Papers");
  const locale = useLocale();
  const dmp = papers.dmp;
  const agreement = papers.agreement;
  const base = `/dashboard/tenancies/${tenancyId}`;

  const dmpStatus = dmp
    ? wasChanged(dmp)
      ? t("dmpChanged", { date: formatDate(dhakaDay(dmp.updated_at), locale) })
      : t("dmpFilled", { date: formatDate(dhakaDay(dmp.created_at), locale) })
    : asTenant
      ? t("dmpTodoTenant")
      : t("dmpTodoLandlord", { name: tenantName });
  const agreementStatus = agreement
    ? wasChanged(agreement)
      ? t("agreementChanged", { date: formatDate(dhakaDay(agreement.updated_at), locale) })
      : t("agreementReady", { date: formatDate(dhakaDay(agreement.created_at), locale) })
    : asTenant
      ? t("agreementTodoTenant", { name: landlordName })
      : t("agreementTodoLandlord");

  return (
    <section
      id="papers"
      aria-labelledby="tenancy-papers"
      className="flex scroll-mt-20 flex-col gap-4 rounded-xl border bg-card p-5"
      data-testid="papers-card"
    >
      <div className="flex flex-col gap-1">
        <h2 id="tenancy-papers" className="flex items-center gap-2 font-semibold">
          <FileText className="size-5 text-muted-foreground" aria-hidden />
          {t("cardTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{asTenant ? t("cardBodyTenant") : t("cardBodyLandlord")}</p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-lg border p-4" data-testid="papers-dmp">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-medium">
              <FileText className="size-4 text-primary" aria-hidden />
              {t("dmpTitle")}
            </h3>
            <Badge variant={dmp ? "success" : "warning"} data-testid="papers-dmp-badge">
              {dmp ? t("badgeFilled") : t("badgeNotFilled")}
            </Badge>
          </div>
          <p className="text-sm" data-testid="papers-dmp-status">
            {dmpStatus}
          </p>
          <div className="mt-auto flex flex-wrap gap-2">
            {papers.can_edit_dmp && (
              <Button asChild size="sm" variant={dmp ? "outline" : "default"}>
                <Link href={`${base}/dmp-form/edit`} data-testid="papers-dmp-edit">
                  <Pencil aria-hidden />
                  {dmp ? t("dmpEdit") : t("dmpFill")}
                </Link>
              </Button>
            )}
            <Button asChild size="sm" variant={papers.can_edit_dmp && !dmp ? "outline" : "default"}>
              <Link href={`${base}/dmp-form`} data-testid="papers-dmp-open">
                <Printer aria-hidden />
                {t("dmpOpen")}
              </Link>
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border p-4" data-testid="papers-agreement">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-medium">
              <FileSignature className="size-4 text-primary" aria-hidden />
              {t("agreementTitle")}
            </h3>
            <Badge variant={agreement ? "success" : "warning"} data-testid="papers-agreement-badge">
              {agreement ? t("badgeReady") : t("badgeNotReady")}
            </Badge>
          </div>
          <p className="text-sm" data-testid="papers-agreement-status">
            {agreementStatus}
          </p>
          <div className="mt-auto flex flex-wrap gap-2">
            {papers.can_edit_agreement && (
              <Button asChild size="sm" variant={agreement ? "outline" : "default"}>
                <Link href={`${base}/agreement/edit`} data-testid="papers-agreement-edit">
                  <Pencil aria-hidden />
                  {agreement ? t("agreementEdit") : t("agreementPrepare")}
                </Link>
              </Button>
            )}
            {agreement && (
              <Button asChild size="sm">
                <Link href={`${base}/agreement`} data-testid="papers-agreement-open">
                  <Printer aria-hidden />
                  {t("agreementOpen")}
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>

      {ended && <p className="text-sm text-muted-foreground">{t("endedNote")}</p>}
    </section>
  );
}
