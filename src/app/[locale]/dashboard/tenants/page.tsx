import type { Metadata } from "next";
import { Building2, ChevronRight, MapPin, Users } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth";
import { areaLabel, getLocationTree } from "@/lib/data/locations";
import { getManagedTenancies } from "@/lib/data/tenancies";
import { formatDate, formatNumber, formatTaka } from "@/lib/format";
import type { ManagedTenancyRow } from "@/types/database";
import { cn, nameInitials } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Tenancy");
  return { title: t("tenantsTitle"), robots: { index: false } };
}

type BuildingGroup = {
  id: string;
  name: string;
  areaId: number;
  units: { id: string; label: string; tenancies: ManagedTenancyRow[] }[];
};

/** Rows come sorted by building and unit (managed_tenancies); keep that order. */
function groupByBuilding(rows: ManagedTenancyRow[]): BuildingGroup[] {
  const groups: BuildingGroup[] = [];
  for (const row of rows) {
    let building = groups.find((g) => g.id === row.building_id);
    if (!building) {
      building = { id: row.building_id, name: row.building_name, areaId: row.area_id, units: [] };
      groups.push(building);
    }
    let unit = building.units.find((u) => u.id === row.unit_id);
    if (!unit) {
      unit = { id: row.unit_id, label: row.unit_label, tenancies: [] };
      building.units.push(unit);
    }
    unit.tenancies.push(row);
  }
  return groups;
}

/**
 * Tenants (H1): every tenancy made through the member's ads (as the poster
 * or a manager of the building), grouped by building and unit. Active ones
 * first; ended ones on their own tab.
 */
export default async function TenantsPage({ searchParams }: PageProps<"/[locale]/dashboard/tenants">) {
  const { tab: tabParam } = await searchParams;
  const tab = tabParam === "ended" ? "ended" : "active";
  const [t, tEnum, tDash, locale, user, tree, rows] = await Promise.all([
    getTranslations("Tenancy"),
    getTranslations("Enums"),
    getTranslations("Dashboard"),
    getLocale(),
    getCurrentUser(),
    getLocationTree(),
    getManagedTenancies(),
  ]);
  if (!user) return null;

  const active = rows.filter((r) => r.status === "active");
  const ended = rows.filter((r) => r.status !== "active");
  const shown = groupByBuilding(tab === "active" ? active : ended);
  const tabs = [
    { key: "active", label: t("tabActive"), count: active.length, href: "/dashboard/tenants" },
    { key: "ended", label: t("tabEnded"), count: ended.length, href: "/dashboard/tenants?tab=ended" },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("tenantsTitle")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("tenantsSubtitle")}</p>
      </div>

      <nav className="-mx-4 flex gap-1 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0" aria-label={t("tenantsTitle")}>
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={tab === item.key ? "page" : undefined}
            className={cn(
              "-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap",
              tab === item.key
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{formatNumber(item.count, locale)}</span>
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <Card className="items-center py-12 text-center">
          <CardHeader className="w-full justify-items-center">
            <span className="mb-2 grid size-12 place-items-center rounded-xl bg-secondary text-secondary-foreground">
              <Users className="size-6" aria-hidden />
            </span>
            <CardTitle className="text-base font-medium">{tab === "active" ? t("emptyActive") : t("emptyEnded")}</CardTitle>
          </CardHeader>
          {tab === "active" && (
            <CardContent>
              <Button asChild variant="outline">
                <Link href="/dashboard/inbox">{tDash("requestsInbox")}</Link>
              </Button>
            </CardContent>
          )}
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {shown.map((b) => {
            const tenancies = b.units.flatMap((u) => u.tenancies);
            const rent = tenancies.reduce((sum, r) => sum + r.monthly_rent, 0);
            return (
              <li key={b.id}>
                <Card className="gap-4 py-5" data-testid="tenants-building">
                  <CardHeader className="gap-1">
                    <CardTitle className="flex items-center gap-2">
                      <Building2 className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                      <Link href={`/dashboard/properties/${b.id}`} className="break-words hover:underline">
                        {b.name}
                      </Link>
                    </CardTitle>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <MapPin className="size-3.5 shrink-0" aria-hidden />
                        {areaLabel(tree, b.areaId, locale)}
                      </span>
                      {tab === "active" && (
                        <span className="font-medium text-foreground">
                          {t("buildingSummary", { count: tenancies.length, rent: formatTaka(rent, locale) })}
                        </span>
                      )}
                    </p>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    {b.units.map((u) => (
                      <section key={u.id} id={`unit-${u.id}`} aria-label={t("unit", { label: u.label })} className="scroll-mt-24">
                        <h3 className="mb-2 text-sm font-semibold">{t("unit", { label: u.label })}</h3>
                        <ul className="flex flex-col divide-y rounded-lg border">
                          {u.tenancies.map((r) => (
                            <li key={r.id}>
                              <Link
                                href={`/dashboard/tenancies/${r.id}`}
                                className="flex items-center gap-3 p-3 outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                                data-testid="tenancy-row"
                              >
                                <Avatar className="size-10">
                                  {r.tenant_avatar && <AvatarImage src={r.tenant_avatar} alt="" />}
                                  <AvatarFallback>{nameInitials(r.tenant_name || t("member"))}</AvatarFallback>
                                </Avatar>
                                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                  <span className="font-medium break-words">{r.tenant_name?.trim() || t("member")}</span>
                                  <span className="text-xs text-muted-foreground">
                                    {tEnum(`householdType.${r.household_type}`)}, {t("people", { count: r.members_count })}
                                  </span>
                                </span>
                                <span className="flex shrink-0 flex-col items-end gap-0.5 text-right text-sm">
                                  <span className="font-semibold">{t("perMonth", { rent: formatTaka(r.monthly_rent, locale) })}</span>
                                  {r.status === "active" ? (
                                    <span className="text-xs text-muted-foreground">{t("since", { date: formatDate(r.start_date, locale) })}</span>
                                  ) : (
                                    <Badge variant="muted">{t("endedOn", { date: formatDate(r.ended_on ?? r.start_date, locale) })}</Badge>
                                  )}
                                </span>
                                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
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
