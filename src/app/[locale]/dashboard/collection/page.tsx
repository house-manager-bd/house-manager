import type { Metadata } from "next";
import { Building2, ChevronLeft, ChevronRight, MapPin, Wallet } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth";
import { areaLabel, getLocationTree } from "@/lib/data/locations";
import { dueRuleOf, getCollectionData } from "@/lib/data/rent";
import { getManagedTenancies } from "@/lib/data/tenancies";
import { formatDate, formatNumber, formatTaka } from "@/lib/format";
import { addMonths, buildRentLedger, formatMonth, monthOf, type LedgerMonth } from "@/lib/rent";
import { dhakaToday } from "@/lib/validation/request";
import { cn } from "@/lib/utils";
import type { ManagedTenancyRow } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Collection");
  return { title: t("title"), robots: { index: false } };
}

type Figures = { due: number; paid: number; left: number; earlier: number };
type Row = { tenancy: ManagedTenancyRow; month: LedgerMonth | null; earlier: number };
type Group = {
  id: string;
  name: string;
  areaId: number;
  /** Unit counts for the member's own buildings; null for another owner's building (a sublet). */
  units: { total: number; occupied: number; free: number } | null;
  rows: Row[];
};

const ZERO: Figures = { due: 0, paid: 0, left: 0, earlier: 0 };

function add(a: Figures, row: Row): Figures {
  return {
    due: a.due + (row.month?.due ?? 0),
    paid: a.paid + (row.month?.paid ?? 0),
    left: a.left + (row.month?.left ?? 0),
    earlier: a.earlier + row.earlier,
  };
}

/**
 * Rent collection (H4): for one month (this month unless ?month=YYYY-MM),
 * each building's tenants with what they owe for the month (rent and
 * bills), what they have paid and what is still due, plus what earlier
 * months still owe, and the building's occupied and free units. Worked out
 * from the same rent ledgers as the tenancy pages.
 */
export default async function CollectionPage({ searchParams }: PageProps<"/[locale]/dashboard/collection">) {
  const { month: monthParam } = await searchParams;
  const [t, tRent, tEnum, tDash, locale, user, tree, tenancies, data] = await Promise.all([
    getTranslations("Collection"),
    getTranslations("Rent"),
    getTranslations("Enums"),
    getTranslations("Dashboard"),
    getLocale(),
    getCurrentUser(),
    getLocationTree(),
    getManagedTenancies(),
    getCollectionData(),
  ]);
  if (!user) return null;

  const today = dhakaToday();
  const current = monthOf(today);
  const earliest = tenancies.reduce((m, r) => (monthOf(r.start_date) < m ? monthOf(r.start_date) : m), current);
  const asked = typeof monthParam === "string" && /^\d{4}-\d{2}$/.test(monthParam) ? `${monthParam}-01` : current;
  const selected = asked > current ? current : asked < earliest ? earliest : asked;
  const money = (n: number) => formatTaka(n, locale);
  const monthName = formatMonth(selected, locale);

  // Each tenancy's rows, read through RLS (the member may also rent somewhere as a tenant: keep only managed ones).
  const managed = new Set(tenancies.map((r) => r.id));
  const byTenancy = <T extends { tenancy_id: string }>(list: T[]) => {
    const map = new Map<string, T[]>();
    for (const x of list) {
      if (!managed.has(x.tenancy_id)) continue;
      map.set(x.tenancy_id, [...(map.get(x.tenancy_id) ?? []), x]);
    }
    return map;
  };
  const payments = byTenancy(data.payments);
  const charges = byTenancy(data.charges);
  const changes = byTenancy(data.changes);
  const dueDays = new Map(data.dueDays.map((d) => [d.tenancy_id, d]));

  let received = 0;
  for (const list of payments.values()) {
    for (const p of list) if (monthOf(p.paid_on) === selected) received += p.amount;
  }

  const rows: Row[] = [];
  for (const r of tenancies) {
    const ledger = buildRentLedger(r, payments.get(r.id) ?? [], today, {
      charges: charges.get(r.id) ?? [],
      changes: changes.get(r.id) ?? [],
      dueRule: dueRuleOf(dueDays.get(r.id)),
    });
    const month = ledger.months.find((m) => m.month === selected && !m.ahead) ?? null;
    const earlier = ledger.months
      .filter((m) => !m.ahead && m.month < selected)
      .reduce((sum, m) => sum + m.left, 0);
    if (month || earlier > 0) rows.push({ tenancy: r, month, earlier });
  }

  // The member's own buildings first (with unit counts), then other owners' buildings with a sublet.
  const groups: Group[] = data.buildings.map((b) => ({
    id: b.building_id,
    name: b.building_name,
    areaId: b.area_id,
    units: { total: b.units_total, occupied: b.units_occupied, free: b.units_free },
    rows: [],
  }));
  for (const row of rows) {
    let g = groups.find((x) => x.id === row.tenancy.building_id);
    if (!g) {
      g = { id: row.tenancy.building_id, name: row.tenancy.building_name, areaId: row.tenancy.area_id, units: null, rows: [] };
      groups.push(g);
    }
    g.rows.push(row);
  }
  for (const g of groups) {
    g.rows.sort((a, b) => a.tenancy.unit_label.localeCompare(b.tenancy.unit_label) || a.tenancy.start_date.localeCompare(b.tenancy.start_date));
  }
  const totals = rows.reduce(add, ZERO);
  const prev = selected > earliest ? addMonths(selected, -1) : null;
  const next = selected < current ? addMonths(selected, 1) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("title")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("subtitle")}</p>
      </div>

      {groups.length === 0 ? (
        <Card className="items-center py-12 text-center">
          <CardHeader className="w-full justify-items-center">
            <span className="mb-2 grid size-12 place-items-center rounded-xl bg-secondary text-secondary-foreground">
              <Wallet className="size-6" aria-hidden />
            </span>
            <CardTitle className="text-base font-medium">{t("empty")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/dashboard/properties">{tDash("myProperties")}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <nav aria-label={t("monthNav")} className="flex items-center justify-between gap-2" data-testid="collection-month-nav">
            {prev ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`/dashboard/collection?month=${prev.slice(0, 7)}`}>
                  <ChevronLeft aria-hidden />
                  <span className="hidden sm:inline">{t("prevMonth")}</span>
                  <span className="sr-only sm:hidden">{t("prevMonth")}</span>
                </Link>
              </Button>
            ) : (
              <span className="w-9" />
            )}
            <h2 className="text-center text-lg font-semibold" data-testid="collection-month">
              {monthName}
            </h2>
            {next ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`/dashboard/collection?month=${next.slice(0, 7)}`}>
                  <span className="hidden sm:inline">{t("nextMonth")}</span>
                  <span className="sr-only sm:hidden">{t("nextMonth")}</span>
                  <ChevronRight aria-hidden />
                </Link>
              </Button>
            ) : (
              <span className="w-9" />
            )}
          </nav>

          <section aria-labelledby="collection-totals" className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-primary/5 p-5">
            <h2 id="collection-totals" className="font-semibold">
              {t("totalsTitle", { month: monthName })}
            </h2>
            <FigureBoxes figures={totals} labels={t} money={money} testId="collection-totals" />
            <p className="text-sm" data-testid="collection-received">
              {t("received", { month: monthName, amount: money(received) })}
            </p>
          </section>

          <ul className="flex flex-col gap-4">
            {groups.map((g) => {
              const figures = g.rows.reduce(add, ZERO);
              return (
                <li key={g.id}>
                  <Card className="gap-4 py-5" data-testid="collection-building">
                    <CardHeader className="gap-1">
                      <CardTitle className="flex items-center gap-2">
                        <Building2 className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                        {g.units ? (
                          <Link href={`/dashboard/properties/${g.id}`} className="break-words hover:underline">
                            {g.name}
                          </Link>
                        ) : (
                          <span className="break-words">{g.name}</span>
                        )}
                      </CardTitle>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <MapPin className="size-3.5 shrink-0" aria-hidden />
                          {areaLabel(tree, g.areaId, locale)}
                        </span>
                        <span className="font-medium text-foreground" data-testid="collection-units">
                          {g.units
                            ? t("units", {
                                total: g.units.total,
                                occupied: formatNumber(g.units.occupied, locale),
                                free: formatNumber(g.units.free, locale),
                              })
                            : t("unitsUnknown")}
                        </span>
                      </p>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                      <FigureBoxes figures={figures} labels={t} money={money} />
                      {g.rows.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{t("noTenancies", { month: monthName })}</p>
                      ) : (
                        <ul className="flex flex-col divide-y rounded-lg border" aria-label={t("caption", { month: monthName })}>
                          {g.rows.map(({ tenancy: r, month: m, earlier }) => (
                            <li key={r.id}>
                              <Link
                                href={`/dashboard/tenancies/${r.id}#rent`}
                                className="flex items-start gap-3 p-3 outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                                data-testid="collection-row"
                              >
                                {/* On phones the amounts go under the name; from sm up, to the right of it. */}
                                <span className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                                  <span className="flex min-w-0 flex-col gap-1">
                                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                      <span className="font-medium break-words">
                                        {t("unit", { label: r.unit_label })}, {r.tenant_name?.trim() || t("member")}
                                      </span>
                                      {r.status !== "active" && <Badge variant="muted">{tEnum(`tenancyStatus.${r.status}`)}</Badge>}
                                    </span>
                                    {m && (
                                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                        <MonthBadge m={m} labels={tRent} />
                                        {m.left > 0 && <span>{tRent("dueBy", { date: formatDate(m.dueBy, locale) })}</span>}
                                      </span>
                                    )}
                                    {earlier > 0 && (
                                      <span className="text-xs font-medium text-destructive" data-testid="collection-earlier">
                                        {t("earlierLine", { amount: money(earlier) })}
                                      </span>
                                    )}
                                  </span>
                                  {m && (
                                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 sm:shrink-0 sm:flex-col sm:items-end sm:text-right">
                                      <span
                                        className={cn(
                                          "font-semibold whitespace-nowrap tabular-nums",
                                          m.state === "overdue" ? "text-destructive" : m.left > 0 ? "text-amber-800" : "text-primary",
                                        )}
                                        data-testid="collection-row-left"
                                      >
                                        {t("rowLeft", { amount: money(m.left) })}
                                      </span>
                                      <span className="text-xs text-muted-foreground tabular-nums">
                                        {t("rowPaid", { paid: money(m.paid), due: money(m.due) })}
                                      </span>
                                    </span>
                                  )}
                                </span>
                                <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

type Labels = Awaited<ReturnType<typeof getTranslations<"Collection">>>;
type RentLabels = Awaited<ReturnType<typeof getTranslations<"Rent">>>;

function FigureBoxes({
  figures,
  labels: t,
  money,
  testId,
}: {
  figures: Figures;
  labels: Labels;
  money: (n: number) => string;
  testId?: string;
}) {
  const items = [
    { key: "due", label: t("due"), value: figures.due, tone: "" },
    { key: "paid", label: t("paid"), value: figures.paid, tone: "" },
    { key: "left", label: t("left"), value: figures.left, tone: figures.left > 0 ? "text-amber-800" : "text-primary" },
    { key: "earlier", label: t("earlier"), value: figures.earlier, tone: figures.earlier > 0 ? "text-destructive" : "" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4" data-testid={testId}>
      {items.map((i) => (
        <div key={i.key} className="min-w-0 rounded-lg bg-muted/50 px-3 py-2">
          <dt className="text-xs text-muted-foreground">{i.label}</dt>
          <dd className={cn("font-semibold break-words tabular-nums", i.tone)} data-testid={testId ? `${testId}-${i.key}` : undefined}>
            {money(i.value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function MonthBadge({ m, labels: t }: { m: LedgerMonth; labels: RentLabels }) {
  if (m.due === 0 && m.paid === 0) return <Badge variant="muted">{t("stateWaived")}</Badge>;
  if (m.state === "paid") return <Badge variant="success">{t("statePaid")}</Badge>;
  if (m.state === "part") return <Badge variant="warning">{t("statePart")}</Badge>;
  if (m.state === "overdue") return <Badge className="bg-destructive/10 text-destructive">{t("stateOverdue")}</Badge>;
  return <Badge variant="outline">{t("stateDue")}</Badge>;
}
