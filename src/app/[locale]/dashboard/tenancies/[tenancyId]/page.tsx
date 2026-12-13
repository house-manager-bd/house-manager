import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getCurrentProfile, getCurrentUser } from "@/lib/auth";
import { areaLabel, getLocationTree } from "@/lib/data/locations";
import { getTenancyMaintenance } from "@/lib/data/maintenance";
import { getRequestNewestUnread } from "@/lib/data/notifications";
import { getPapersNewestUnread, getTenancyPapers } from "@/lib/data/papers";
import { getAdBillingHints, getTenancyRentExtras, getTenancyRentPayments } from "@/lib/data/rent";
import { getTenancyInfo } from "@/lib/data/tenancies";
import { MarkRequestNotificationsRead } from "@/components/notifications/mark-request-read";
import { MarkPapersNotificationsRead } from "@/components/papers/mark-papers-read";
import { TenancyView } from "@/components/tenancies/tenancy-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Tenancy");
  return { title: t("pageTitle"), robots: { index: false } };
}

/**
 * One tenancy (H1), for its tenant and its landlord side (the ad's poster
 * and the building's managers). Everybody else gets "page not found",
 * admins included: the page shows phone numbers and the exact address.
 */
export default async function TenancyPage({
  params,
  searchParams,
}: PageProps<"/[locale]/dashboard/tenancies/[tenancyId]">) {
  const [{ tenancyId }, { done }] = await Promise.all([params, searchParams]);
  const [t, locale, user, profile, tree, info, payments, extras, maintenance, papers] = await Promise.all([
    getTranslations("Tenancy"),
    getLocale(),
    getCurrentUser(),
    getCurrentProfile(),
    getLocationTree(),
    getTenancyInfo(tenancyId),
    getTenancyRentPayments(tenancyId),
    getTenancyRentExtras(tenancyId),
    getTenancyMaintenance(tenancyId),
    getTenancyPapers(tenancyId),
  ]);
  if (!user || !info) notFound();
  // The tenant opens the page the tenancy_ended notification points to; it
  // carries the tenancy's request, so it is marked read here too.
  const [newestUnread, adHints, papersUnread] = await Promise.all([
    info.my_side === "tenant" ? getRequestNewestUnread(info.request_id) : null,
    // H4: what the ad said about bills, as hints for the landlord's bill form.
    info.my_side === "landlord" ? getAdBillingHints(info.listing_id) : null,
    // H5: the landlord side's news about the DMP form (the tenant's go with the request above).
    info.my_side === "landlord" ? getPapersNewestUnread(tenancyId) : null,
  ]);

  return (
    <>
      {newestUnread && <MarkRequestNotificationsRead requestId={info.request_id} newest={newestUnread} />}
      {papersUnread && <MarkPapersNotificationsRead tenancyId={info.id} newest={papersUnread} />}
      <TenancyView
        info={info}
        payments={payments}
        canRecord={info.my_side === "landlord" && !profile?.is_banned}
        extras={extras}
        adHints={adHints}
        maintenance={maintenance}
        papers={papers}
        userId={user.id}
        canRaise={info.my_side === "tenant" && info.status === "active" && !profile?.is_banned}
        area={areaLabel(tree, info.area_id, locale)}
        done={typeof done === "string" ? done : undefined}
        back={
          info.my_side === "tenant"
            ? { href: "/dashboard/home", label: t("myHomeTitle") }
            : { href: info.status === "active" ? "/dashboard/tenants" : "/dashboard/tenants?tab=ended", label: t("tenantsTitle") }
        }
      />
    </>
  );
}
