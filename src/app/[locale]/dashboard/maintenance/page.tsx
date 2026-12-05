import type { Metadata } from "next";
import { Building2, MapPin, Wrench } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth";
import { areaLabel, getLocationTree } from "@/lib/data/locations";
import { getManagedMaintenance } from "@/lib/data/maintenance";
import { formatNumber } from "@/lib/format";
import { isOpenStatus } from "@/lib/maintenance";
import { cn } from "@/lib/utils";
import type { ManagedMaintenanceRow } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MaintenanceRows } from "@/components/maintenance/maintenance-rows";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Maintenance");
  return { title: t("pageTitle"), robots: { index: false } };
}

type BuildingGroup = { id: string; name: string; areaId: number; rows: ManagedMaintenanceRow[] };

/** Rows come sorted by building, open and urgent first (managed_maintenance_requests); keep that order. */
function groupByBuilding(rows: ManagedMaintenanceRow[]): BuildingGroup[] {
  const groups: BuildingGroup[] = [];
  for (const row of rows) {
    let building = groups.find((g) => g.id === row.building_id);
    if (!building) {
      building = { id: row.building_id, name: row.building_name, areaId: row.area_id, rows: [] };
      groups.push(building);
    }
    building.rows.push(row);
  }
  return groups;
}

/**
 * Maintenance (H3): every problem the member's tenants have reported (as the
 * ad's poster or a manager of the building), one card per building. Open
 * ones (waiting or in progress) on the first tab, urgent first; done,
 * declined and withdrawn ones on the second.
 */
export default async function MaintenancePage({ searchParams }: PageProps<"/[locale]/dashboard/maintenance">) {
  const { tab: tabParam } = await searchParams;
  const tab = tabParam === "closed" ? "closed" : "open";
  const [t, tTenancy, locale, user, tree, rows] = await Promise.all([
    getTranslations("Maintenance"),
    getTranslations("Tenancy"),
    getLocale(),
    getCurrentUser(),
    getLocationTree(),
    getManagedMaintenance(),
  ]);
  if (!user) return null;

  const open = rows.filter((r) => isOpenStatus(r.status));
  const closed = rows.filter((r) => !isOpenStatus(r.status));
  const shown = groupByBuilding(tab === "open" ? open : closed);
  const tabs = [
    { key: "open", label: t("tabOpen"), count: open.length, href: "/dashboard/maintenance" },
    { key: "closed", label: t("tabClosed"), count: closed.length, href: "/dashboard/maintenance?tab=closed" },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("pageTitle")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("subtitle")}</p>
      </div>

      <nav className="-mx-4 flex gap-1 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0" aria-label={t("pageTitle")}>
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
              <Wrench className="size-6" aria-hidden />
            </span>
            <CardTitle className="text-base font-medium">{tab === "open" ? t("emptyOpen") : t("emptyClosed")}</CardTitle>
          </CardHeader>
          {tab === "open" && (
            <CardContent>
              <Button asChild variant="outline">
                <Link href="/dashboard/tenants">{tTenancy("tenantsTitle")}</Link>
              </Button>
            </CardContent>
          )}
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {shown.map((b) => {
            const urgent = b.rows.filter((r) => isOpenStatus(r.status) && r.priority === "urgent").length;
            return (
              <li key={b.id}>
                <Card className="gap-4 py-5" data-testid="maintenance-building">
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
                      {tab === "open" && (
                        <span className={cn("font-medium", urgent > 0 ? "text-destructive" : "text-foreground")}>
                          {t("buildingSummary", { open: b.rows.length, urgent })}
                        </span>
                      )}
                    </p>
                  </CardHeader>
                  <CardContent>
                    <MaintenanceRows
                      rows={b.rows}
                      subline={(r) => {
                        const row = r as ManagedMaintenanceRow;
                        const name = row.tenant_name?.trim() || t("member");
                        const line = t("unitTenant", { unit: row.unit_label, name });
                        return row.tenancy_status === "active" ? line : `${line} (${t("tenancyEnded")})`;
                      }}
                    />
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
