import type { Metadata } from "next";
import { Building2, ChevronRight, MapPin, Megaphone, Siren } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { areaLabel, getLocationTree } from "@/lib/data/locations";
import { getBoardBuildings, getBuildingAlerts, getBuildingNotices } from "@/lib/data/board";
import { formatShortMoment } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AlertListRow } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ALERT_ICON } from "@/components/board/board-look";
import { NoticeRows } from "@/components/board/notice-rows";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Board");
  return { title: t("pageTitle"), robots: { index: false } };
}

/**
 * Notices (H6): one card per building the member manages or rents in, with
 * its open emergency alerts, its notices (all of them for the landlord side,
 * those that reached them for a tenant) and its alerts of the last 30 days.
 * The landlord side posts notices from here; everyone can send an alert.
 */
export default async function NoticesPage() {
  const [t, tEnum, locale, tree, buildings] = await Promise.all([
    getTranslations("Board"),
    getTranslations("Enums"),
    getLocale(),
    getLocationTree(),
    getBoardBuildings(),
  ]);
  const details = await Promise.all(
    buildings.map(async (b) => {
      const [notices, alerts] = await Promise.all([getBuildingNotices(b.building_id), getBuildingAlerts(b.building_id)]);
      return { building: b, notices, alerts };
    }),
  );

  function alertLine(a: AlertListRow) {
    const name = a.raised_by_name?.trim() || t("member");
    return a.raised_unit_label
      ? t("alertByUnit", { name, unit: a.raised_unit_label, moment: formatShortMoment(a.created_at, locale) })
      : t("alertBy", { name, moment: formatShortMoment(a.created_at, locale) });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("pageTitle")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("subtitle")}</p>
      </div>

      {details.length === 0 ? (
        <Card className="items-center py-12 text-center" data-testid="board-empty">
          <CardHeader className="w-full justify-items-center">
            <span className="mb-2 grid size-12 place-items-center rounded-xl bg-secondary text-secondary-foreground">
              <Megaphone className="size-6" aria-hidden />
            </span>
            <CardTitle className="text-base font-medium">{t("emptyTitle")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("emptyBody")}</p>
          </CardHeader>
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {details.map(({ building: b, notices, alerts }) => {
            const asLandlord = b.my_side === "landlord";
            const open = alerts.filter((a) => a.state === "open");
            const past = alerts.filter((a) => a.state !== "open");
            const buildingId = encodeURIComponent(b.building_id);
            return (
              <li key={b.building_id} id={`building-${b.building_id}`} className="scroll-mt-20">
                <Card className="gap-4 py-5" data-testid="board-building">
                  <CardHeader className="gap-1">
                    <CardTitle className="flex items-center gap-2">
                      <Building2 className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                      {asLandlord ? (
                        <Link href={`/dashboard/properties/${b.building_id}`} className="break-words hover:underline">
                          {b.building_name}
                        </Link>
                      ) : (
                        <span className="break-words">{b.building_name}</span>
                      )}
                    </CardTitle>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <MapPin className="size-3.5 shrink-0" aria-hidden />
                        {areaLabel(tree, b.area_id, locale)}
                      </span>
                      <span className="text-foreground" data-testid="board-building-line">
                        {asLandlord
                          ? t("tenantsCount", { count: b.tenants_count })
                          : t("yourUnits", { units: (b.unit_labels ?? []).join(", ") })}
                      </span>
                    </p>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-5">
                    {open.length > 0 && (
                      <ul className="flex flex-col gap-2" data-testid="board-open-alerts">
                        {open.map((a) => {
                          const Icon = ALERT_ICON[a.kind];
                          return (
                            <li key={a.id}>
                              <Link
                                href={`/dashboard/alerts/${a.id}`}
                                className="flex items-center gap-3 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 outline-none hover:bg-destructive/15 focus-visible:ring-[3px] focus-visible:ring-destructive/30"
                              >
                                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-destructive text-white">
                                  <Icon className="size-4.5" aria-hidden />
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col">
                                  <span className="font-semibold break-words text-destructive">
                                    {t("openAlert", { kind: tEnum(`alertKind.${a.kind}`) })}
                                  </span>
                                  <span className="text-xs text-foreground/80">
                                    {alertLine(a)} · {t("safeCount", { safe: a.members_safe, total: a.members_total })}
                                  </span>
                                </span>
                                <ChevronRight className="size-4 shrink-0 text-destructive" aria-hidden />
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {b.can_post && (
                        <Button asChild>
                          <Link href={`/dashboard/notices/new?building=${buildingId}`} data-testid="board-post">
                            <Megaphone aria-hidden />
                            {t("postOpen")}
                          </Link>
                        </Button>
                      )}
                      <Button
                        asChild
                        variant="outline"
                        className="border-destructive/40 text-destructive hover:text-destructive"
                      >
                        <Link href={`/dashboard/alerts/new?building=${buildingId}`} data-testid="board-alert">
                          <Siren aria-hidden />
                          {t("alertOpen")}
                        </Link>
                      </Button>
                    </div>

                    <section aria-labelledby={`notices-${b.building_id}`} className="flex flex-col gap-2">
                      <h2 id={`notices-${b.building_id}`} className="text-sm font-semibold">
                        {t("noticesTitle")}
                      </h2>
                      {notices.length === 0 ? (
                        <p className="text-sm text-muted-foreground" data-testid="board-no-notices">
                          {asLandlord ? t("noNoticesLandlord") : t("noNoticesTenant")}
                        </p>
                      ) : (
                        <NoticeRows rows={notices} asLandlord={asLandlord} />
                      )}
                    </section>

                    {past.length > 0 && (
                      <section aria-labelledby={`alerts-${b.building_id}`} className="flex flex-col gap-2">
                        <h2 id={`alerts-${b.building_id}`} className="text-sm font-semibold">
                          {t("recentAlerts")}
                        </h2>
                        <ul className="flex flex-col divide-y rounded-lg border" data-testid="board-past-alerts">
                          {past.map((a) => {
                            const Icon = ALERT_ICON[a.kind];
                            return (
                              <li key={a.id}>
                                <Link
                                  href={`/dashboard/alerts/${a.id}`}
                                  className="flex items-center gap-3 px-4 py-3 outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
                                >
                                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                                    <Icon className="size-4" aria-hidden />
                                  </span>
                                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                    <span className="flex flex-wrap items-center gap-2">
                                      <span className="font-medium break-words">{tEnum(`alertKind.${a.kind}`)}</span>
                                      <Badge variant={a.state === "all_clear" ? "success" : "muted"}>
                                        {tEnum(`alertState.${a.state}`)}
                                      </Badge>
                                    </span>
                                    <span className={cn("text-xs text-muted-foreground")}>{alertLine(a)}</span>
                                  </span>
                                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    )}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
