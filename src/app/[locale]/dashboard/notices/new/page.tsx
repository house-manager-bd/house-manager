import type { Metadata } from "next";
import { ArrowLeft, Megaphone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { NOTICE_FORM_KINDS } from "@/lib/board";
import { getBoardBuildings, getNoticeFormTenancies } from "@/lib/data/board";
import { dhakaToday } from "@/lib/validation/request";
import type { NoticeKind } from "@/types/database";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { NoticeForm } from "@/components/board/notice-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("NoticeForm");
  return { title: t("pageTitle"), robots: { index: false } };
}

/**
 * Posting a notice (H6), for the landlord side of one building
 * (?building=). ?kind=rent_change&tenancy= starts on a rent change notice
 * for that tenancy (the tenancy page links here).
 */
export default async function NewNoticePage({ searchParams }: PageProps<"/[locale]/dashboard/notices/new">) {
  const { building, kind, tenancy } = await searchParams;
  const [t, buildings] = await Promise.all([getTranslations("NoticeForm"), getBoardBuildings()]);
  const b = buildings.find((x) => x.building_id === building && x.my_side === "landlord");

  const back = (
    <Link href="/dashboard/notices" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      {t("back")}
    </Link>
  );

  if (!b || !b.can_post) {
    return (
      <div className="flex flex-col gap-6">
        {back}
        <Card className="items-center py-12 text-center" data-testid="notice-not-allowed">
          <CardHeader className="w-full justify-items-center">
            <span className="mb-2 grid size-12 place-items-center rounded-xl bg-secondary text-secondary-foreground">
              <Megaphone className="size-6" aria-hidden />
            </span>
            <CardTitle className="text-base font-medium">{b ? t("suspended") : t("notAllowed")}</CardTitle>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const tenancies = await getNoticeFormTenancies(b.building_id);
  const initialKind: NoticeKind = (NOTICE_FORM_KINDS as readonly string[]).includes(String(kind))
    ? (kind as NoticeKind)
    : "general";
  const initialTenancy = tenancies.find((x) => x.tenancy_id === tenancy)?.tenancy_id ?? null;

  return (
    <div className="flex flex-col gap-6">
      {back}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("pageTitle")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("subtitle", { building: b.building_name })}</p>
      </div>
      {tenancies.length === 0 ? (
        <Card className="items-center py-12 text-center" data-testid="notice-no-tenants">
          <CardHeader className="w-full justify-items-center">
            <CardTitle className="text-base font-medium">{t("noTenants", { building: b.building_name })}</CardTitle>
          </CardHeader>
        </Card>
      ) : (
        <NoticeForm
          buildingId={b.building_id}
          tenancies={tenancies}
          initialKind={initialKind}
          initialTenancy={initialTenancy}
          today={dhakaToday()}
        />
      )}
    </div>
  );
}
