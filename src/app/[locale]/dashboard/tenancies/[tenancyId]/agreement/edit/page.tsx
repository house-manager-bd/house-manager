import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadPapersPage } from "@/lib/data/papers-page";
import { formatDate, formatNumber, formatTaka } from "@/lib/format";
import { defaultAgreementTerms, firstPartyName } from "@/lib/papers";
import { AgreementEditor } from "@/components/papers/agreement-editor";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AgreementEdit");
  return { title: t("pageTitle"), robots: { index: false } };
}

/**
 * H5: the landlord side (the ad's poster and the building's managers, not
 * suspended) prepares or changes the rental agreement of an active tenancy.
 * Everybody else is sent to the agreement itself (or gets "page not found"
 * when it is not their tenancy).
 */
export default async function AgreementEditPage({ params }: PageProps<"/[locale]/dashboard/tenancies/[tenancyId]/agreement/edit">) {
  const { tenancyId } = await params;
  const [t, tAgreement, locale, user] = await Promise.all([
    getTranslations("AgreementEdit"),
    getTranslations("Agreement"),
    getLocale(),
    getCurrentUser(),
  ]);
  const data = user ? await loadPapersPage(tenancyId, locale) : null;
  if (!user || !data) notFound();
  const { info, papers } = data;
  if (!papers.can_edit_agreement) {
    return redirect({ href: `/dashboard/tenancies/${tenancyId}/agreement`, locale: locale as "bn" | "en" });
  }

  const num = (n: number) => formatNumber(n, locale);
  const due =
    papers.due_day === null
      ? tAgreement("dueDefault")
      : papers.due_next_month
        ? tAgreement("dueNext", { day: num(papers.due_day) })
        : tAgreement("dueSame", { day: num(papers.due_day) });
  const owner = firstPartyName(info, papers);
  const firstPartyNote = papers.first_party_is_me
    ? null
    : papers.first_party_is_poster
      ? t("firstPartyOther", { name: owner || tAgreement("member") })
      : t("firstPartyOwner", { name: owner || tAgreement("member") });

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/dashboard/tenancies/${tenancyId}#papers`}
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold sm:text-3xl">{papers.agreement ? t("titleEdit") : t("title")}</h1>
        <p className="text-muted-foreground">
          {t("intro", { name: info.tenant_name?.trim() || tAgreement("member"), unit: info.unit_label })}
        </p>
      </div>
      <AgreementEditor
        tenancyId={tenancyId}
        terms={papers.agreement ?? defaultAgreementTerms(papers)}
        own={
          papers.first_party_is_me
            ? {
                fatherName: papers.first_party_father_name ?? "",
                address: papers.first_party_address ?? "",
                nidLast4: papers.first_party_nid_last4,
              }
            : null
        }
        fixed={{
          rent: formatTaka(info.monthly_rent, locale),
          advance: info.advance_amount > 0 ? formatTaka(info.advance_amount, locale) : t("noAdvance"),
          start: formatDate(info.start_date, locale),
          due,
          advanceOverLimit: info.advance_amount > info.monthly_rent,
          firstPartyNote,
        }}
      />
    </div>
  );
}
