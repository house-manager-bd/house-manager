import type { Metadata } from "next";
import { ArrowLeft, BadgeCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadPapersPage } from "@/lib/data/papers-page";
import { formatDate } from "@/lib/format";
import { formatBdPhoneLocal } from "@/lib/phone";
import { DmpFormEditor } from "@/components/papers/dmp-form-editor";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("DmpEdit");
  return { title: t("pageTitle"), robots: { index: false } };
}

/**
 * H5: the tenant of an active tenancy fills in (or corrects) the rest of the
 * DMP tenant form. Everybody else is sent to the form itself (or gets
 * "page not found" when it is not their tenancy).
 */
export default async function DmpFormEditPage({ params }: PageProps<"/[locale]/dashboard/tenancies/[tenancyId]/dmp-form/edit">) {
  const { tenancyId } = await params;
  const [t, locale, user] = await Promise.all([getTranslations("DmpEdit"), getLocale(), getCurrentUser()]);
  const data = user ? await loadPapersPage(tenancyId, locale) : null;
  if (!user || !data) notFound();
  const { info, papers } = data;
  if (!papers.can_edit_dmp) {
    return redirect({ href: `/dashboard/tenancies/${tenancyId}/dmp-form`, locale: locale as "bn" | "en" });
  }

  const known: [string, string][] = [
    [t("knownName"), info.tenant_name?.trim() || "-"],
    [t("knownMobile"), papers.tenant_phone ? formatBdPhoneLocal(papers.tenant_phone) : t("knownMissing")],
    [t("knownNid"), papers.tenant_nid_last4 ? t("knownNidValue", { last4: papers.tenant_nid_last4 }) : t("knownMissing")],
    [t("knownPermanent"), papers.tenant_permanent_address ?? t("knownMissing")],
    [t("knownHome"), t("knownHomeValue", { unit: info.unit_label, building: info.building_name, area: data.area })],
    [t("knownSince"), formatDate(info.start_date, locale)],
  ];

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
        <h1 className="text-2xl font-bold sm:text-3xl">{papers.dmp ? t("titleEdit") : t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>

      <section aria-labelledby="dmp-known" className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-primary/5 p-4 sm:p-5">
        <h2 id="dmp-known" className="flex items-center gap-2 font-semibold">
          <BadgeCheck className="size-5 text-primary" aria-hidden />
          {t("knownTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("knownBody")}</p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {known.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <DmpFormEditor
        tenancyId={tenancyId}
        form={papers.dmp}
        occupation={info.occupation}
        email={user.email || null}
        householdCount={info.members_count}
      />
    </div>
  );
}
