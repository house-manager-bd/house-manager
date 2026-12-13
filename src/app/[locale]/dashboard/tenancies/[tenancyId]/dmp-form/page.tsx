import type { Metadata } from "next";
import { Info } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getPapersNewestUnread, getTenantPhotoUrl, papersNids } from "@/lib/data/papers";
import { loadPapersPage } from "@/lib/data/papers-page";
import { firstPartyName } from "@/lib/papers";
import { DmpFormView } from "@/components/papers/dmp-form-view";
import { MarkPapersNotificationsRead } from "@/components/papers/mark-papers-read";
import { PaperToolbar } from "@/components/papers/paper-toolbar";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("DmpForm");
  return { title: t("pageTitle"), robots: { index: false } };
}

/**
 * H5: the DMP tenant registration form of one tenancy, print-ready, for its
 * tenant and its landlord side only (everybody else, admins included, gets
 * "page not found": it shows the NID, photo and addresses). ?nid=show shows
 * the NID number in full (F8); ?done=saved after the tenant saved it.
 */
export default async function DmpFormPage({ params, searchParams }: PageProps<"/[locale]/dashboard/tenancies/[tenancyId]/dmp-form">) {
  const [{ tenancyId }, { done, nid }] = await Promise.all([params, searchParams]);
  const [t, locale, user] = await Promise.all([getTranslations("DmpForm"), getLocale(), getCurrentUser()]);
  const data = user ? await loadPapersPage(tenancyId, locale) : null;
  if (!user || !data) notFound();
  const { info, papers } = data;
  const showNid = nid === "show";
  const [photoUrl, newestUnread] = await Promise.all([
    getTenantPhotoUrl(papers.tenant_photo_path),
    getPapersNewestUnread(tenancyId),
  ]);
  const nids = papersNids(info, papers, showNid);
  const asTenant = papers.my_side === "tenant";
  const tenantName = info.tenant_name?.trim() || t("member");

  return (
    <div className="flex flex-col gap-6">
      {newestUnread && <MarkPapersNotificationsRead tenancyId={tenancyId} newest={newestUnread} />}
      <h1 className="sr-only">{t("pageTitle")}</h1>
      <PaperToolbar
        tenancyId={tenancyId}
        paper="dmp-form"
        showNid={showNid}
        hasNid={Boolean(papers.tenant_nid_last4)}
        edit={papers.can_edit_dmp && papers.dmp ? { label: t("edit") } : undefined}
        done={done === "saved" && papers.dmp ? { title: t("doneSaved"), body: t("doneSavedBody") } : null}
      >
        {locale === "en" && <p className="text-sm text-muted-foreground">{t("banglaNote")}</p>}
        {!papers.dmp && (
          <p className="flex items-start gap-2 rounded-lg border border-accent/50 bg-accent/10 p-3 text-sm" data-testid="dmp-not-filled">
            <Info className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
            <span className="flex flex-col gap-2">
              <span>{asTenant ? t("notFilledTenant") : t("notFilledLandlord", { name: tenantName })}</span>
              {papers.can_edit_dmp && (
                <Link href={`/dashboard/tenancies/${tenancyId}/dmp-form/edit`} className="w-fit font-medium text-primary underline">
                  {t("fillNow")}
                </Link>
              )}
            </span>
          </p>
        )}
        <p className="text-sm text-muted-foreground">{asTenant ? t("submitNoteTenant") : t("submitNoteLandlord")}</p>
      </PaperToolbar>

      <DmpFormView
        info={info}
        papers={papers}
        area={data.area}
        thana={data.thana}
        division={data.division === "mirpur" ? t("divisionMirpur") : null}
        nid={nids.tenant}
        photoUrl={photoUrl}
        landlordName={firstPartyName(info, papers) ?? info.landlord_name}
      />
    </div>
  );
}
