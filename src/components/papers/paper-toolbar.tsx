import type { ReactNode } from "react";
import { ArrowLeft, Eye, EyeOff, Languages, Pencil } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { FormSuccessStatic } from "@/components/ui/success-note";
import { PrintButton } from "@/components/rent/print-button";

/**
 * H5: the bar above a printable paper (the DMP form or the agreement): back
 * to the tenancy, a success note after saving, Print or save as PDF, the
 * paper in the other language, showing the NID numbers in full (F8: only on
 * request) and, for the side that writes the paper, a link to change it.
 * Nothing here is printed.
 */
export function PaperToolbar({
  tenancyId,
  paper,
  showNid,
  hasNid,
  edit,
  done,
  children,
}: {
  tenancyId: string;
  paper: "dmp-form" | "agreement";
  showNid: boolean;
  /** At least one NID number is on the paper, so the Show button makes sense. */
  hasNid: boolean;
  edit?: { label: string };
  done?: { title: string; body?: string } | null;
  /** Notes under the buttons (hints, warnings). */
  children?: ReactNode;
}) {
  const t = useTranslations("Papers");
  const locale = useLocale();
  const other = locale === "bn" ? "en" : "bn";
  const path = `/dashboard/tenancies/${tenancyId}/${paper}`;
  const query = showNid ? "?nid=show" : "";
  // Each label is written in the language it switches to, as the header's language button.
  const otherLabel =
    paper === "dmp-form"
      ? other === "en"
        ? "Form in English"
        : "বাংলায় ফরম"
      : other === "en"
        ? "Agreement in English"
        : "বাংলায় চুক্তিপত্র";

  return (
    <div className="flex flex-col gap-3 print:hidden">
      <Link
        href={`/dashboard/tenancies/${tenancyId}#papers`}
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      {done && <FormSuccessStatic title={done.title} body={done.body} />}
      <div className="flex flex-wrap items-center gap-2">
        <PrintButton testId={paper === "dmp-form" ? "dmp-print" : "agreement-print"} />
        <Button asChild variant="outline">
          <Link href={`${path}${query}`} locale={other} lang={other} data-testid="paper-language">
            <Languages aria-hidden />
            {otherLabel}
          </Link>
        </Button>
        {hasNid && (
          <Button asChild variant="outline">
            <Link href={showNid ? path : `${path}?nid=show`} data-testid="paper-nid-toggle" scroll={false}>
              {showNid ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              {showNid ? t("nidHide") : t("nidShow")}
            </Link>
          </Button>
        )}
        {edit && (
          <Button asChild variant="outline">
            <Link href={`${path}/edit`} data-testid="paper-edit">
              <Pencil aria-hidden />
              {edit.label}
            </Link>
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{hasNid && !showNid ? t("printHintNid") : t("printHint")}</p>
      {children}
    </div>
  );
}
