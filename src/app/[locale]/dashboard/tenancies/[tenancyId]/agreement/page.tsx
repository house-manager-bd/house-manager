import type { Metadata } from "next";
import { ArrowLeft, Info, Scale, TriangleAlert } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getPapersNewestUnread, papersNids } from "@/lib/data/papers";
import { loadPapersPage } from "@/lib/data/papers-page";
import { firstPartyName } from "@/lib/papers";
import { Button } from "@/components/ui/button";
import { AgreementView } from "@/components/papers/agreement-view";
import { MarkPapersNotificationsRead } from "@/components/papers/mark-papers-read";
import { PaperToolbar } from "@/components/papers/paper-toolbar";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Agreement");
  return { title: t("pageTitle"), robots: { index: false } };
}

/**
 * H5: the rental agreement of one tenancy, print-ready, for its tenant and
 * its landlord side only (everybody else, admins included, gets "page not
 * found"). Before the landlord side prepares it, a note says so. ?nid=show
 * shows the NID numbers in full (F8); ?done=saved after it was saved.
 */
export default async function AgreementPage({ params, searchParams }: PageProps<"/[locale]/dashboard/tenancies/[tenancyId]/agreement">) {
  const [{ tenancyId }, { done, nid }] = await Promise.all([params, searchParams]);
  const [t, locale, user] = await Promise.all([getTranslations("Agreement"), getLocale(), getCurrentUser()]);
  const data = user ? await loadPapersPage(tenancyId, locale) : null;
  if (!user || !data) notFound();
  const { info, papers } = data;
  const newestUnread = await getPapersNewestUnread(tenancyId);
  const asTenant = papers.my_side === "tenant";
  const agreement = papers.agreement;

  if (!agreement) {
    return (
      <div className="flex flex-col gap-6">
        {newestUnread && <MarkPapersNotificationsRead tenancyId={tenancyId} newest={newestUnread} />}
        <Link
          href={`/dashboard/tenancies/${tenancyId}#papers`}
          className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t("back")}
        </Link>
        <h1 className="text-2xl font-bold sm:text-3xl">{t("pageTitle")}</h1>
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-5" data-testid="agreement-not-ready">
          <p>{asTenant ? t("notReadyTenant", { name: info.landlord_name?.trim() || t("member") }) : t("notReadyLandlord")}</p>
          {papers.can_edit_agreement && (
            <Button asChild className="w-fit">
              <Link href={`/dashboard/tenancies/${tenancyId}/agreement/edit`}>{t("prepare")}</Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  const showNid = nid === "show";
  const nids = papersNids(info, papers, showNid);
  const advanceOverLimit = info.advance_amount > info.monthly_rent;

  return (
    <div className="flex flex-col gap-6">
      {newestUnread && <MarkPapersNotificationsRead tenancyId={tenancyId} newest={newestUnread} />}
      <h1 className="sr-only">{t("pageTitle")}</h1>
      <PaperToolbar
        tenancyId={tenancyId}
        paper="agreement"
        showNid={showNid}
        hasNid={Boolean(papers.tenant_nid_last4 || papers.first_party_nid_last4)}
        edit={papers.can_edit_agreement ? { label: t("edit") } : undefined}
        done={done === "saved" ? { title: t("doneSaved"), body: t("doneSavedBody") } : null}
      >
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("stampNote")}
        </p>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Scale className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {t("legalNote")}{" "}
            <Link href="/rights" className="font-medium text-primary underline">
              {t("rightsLink")}
            </Link>
          </span>
        </p>
        {!asTenant && advanceOverLimit && (
          <p className="flex items-start gap-2 rounded-lg border border-accent/50 bg-accent/10 p-3 text-sm" data-testid="agreement-advance-warning">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
            {t("advanceWarning")}
          </p>
        )}
        {!papers.dmp && <p className="text-sm text-muted-foreground">{t("dmpMissingNote")}</p>}
      </PaperToolbar>

      <AgreementView
        info={info}
        papers={papers}
        agreement={agreement}
        area={data.area}
        thana={data.thana}
        firstParty={firstPartyName(info, papers)}
        nids={nids}
      />
    </div>
  );
}
