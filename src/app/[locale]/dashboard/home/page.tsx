import type { Metadata } from "next";
import { ChevronRight, House, ImageOff, MapPin, Search } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentProfile, getCurrentUser } from "@/lib/auth";
import { areaLabel, getLocationTree } from "@/lib/data/locations";
import { getTenancyMaintenance } from "@/lib/data/maintenance";
import { getRequestNewestUnread } from "@/lib/data/notifications";
import { getTenancyPapers } from "@/lib/data/papers";
import { getTenancyRentExtras, getTenancyRentPayments, type TenancyRentExtras } from "@/lib/data/rent";
import { getMyTenancies, getTenancyInfo } from "@/lib/data/tenancies";
import { formatDate, formatTaka } from "@/lib/format";
import { photoUrl } from "@/lib/photos";
import type { MyTenancyRow } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MarkRequestNotificationsRead } from "@/components/notifications/mark-request-read";
import { TenancyView } from "@/components/tenancies/tenancy-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Tenancy");
  return { title: t("myHomeTitle"), robots: { index: false } };
}

/**
 * My home (H1): the place the member rents through House Manager. With one
 * active tenancy the page shows it in full; with several, a card for each.
 * Earlier tenancies are listed below.
 */
export default async function MyHomePage() {
  const [t, locale, user, profile, tree, tenancies] = await Promise.all([
    getTranslations("Tenancy"),
    getLocale(),
    getCurrentUser(),
    getCurrentProfile(),
    getLocationTree(),
    getMyTenancies(),
  ]);
  if (!user) return null;

  const active = tenancies.filter((r) => r.status === "active");
  const past = tenancies.filter((r) => r.status !== "active");
  const noExtras: TenancyRentExtras = { charges: [], allCharges: [], changes: [], dueRule: null };
  const [only, payments, maintenance, extras, papers] =
    active.length === 1
      ? await Promise.all([
          getTenancyInfo(active[0].id),
          getTenancyRentPayments(active[0].id),
          getTenancyMaintenance(active[0].id),
          getTenancyRentExtras(active[0].id),
          getTenancyPapers(active[0].id),
        ])
      : [null, [], [], noExtras, null];
  const newestUnread = only ? await getRequestNewestUnread(only.request_id) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("myHomeTitle")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("myHomeSubtitle")}</p>
      </div>

      {only ? (
        <>
          {newestUnread && <MarkRequestNotificationsRead requestId={only.request_id} newest={newestUnread} />}
          <TenancyView
            info={only}
            payments={payments}
            // My home is the tenant's own page; the tenant never records payments.
            canRecord={false}
            extras={extras}
            maintenance={maintenance}
            papers={papers}
            userId={user.id}
            canRaise={only.status === "active" && !profile?.is_banned}
            area={areaLabel(tree, only.area_id, locale)}
            titleAs="h2"
          />
        </>
      ) : active.length > 1 ? (
        <section aria-labelledby="my-places" className="flex flex-col gap-3">
          <h2 id="my-places" className="text-lg font-semibold">
            {t("myHomePlaces")}
          </h2>
          <ul className="flex flex-col gap-3">
            {active.map((r) => (
              <li key={r.id}>
                <TenancyCard row={r} area={areaLabel(tree, r.area_id, locale)} locale={locale} />
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <Card className="items-center py-12 text-center">
          <CardHeader className="w-full justify-items-center">
            <span className="mb-2 grid size-12 place-items-center rounded-xl bg-secondary text-secondary-foreground">
              <House className="size-6" aria-hidden />
            </span>
            <CardTitle className="text-base font-medium">{t("myHomeEmpty")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/ads">
                <Search aria-hidden />
                {t("searchAds")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {past.length > 0 && (
        <section aria-labelledby="past-tenancies" className="flex flex-col gap-3">
          <h2 id="past-tenancies" className="text-lg font-semibold">
            {t("pastTitle")}
          </h2>
          <ul className="flex flex-col gap-3">
            {past.map((r) => (
              <li key={r.id}>
                <TenancyCard row={r} area={areaLabel(tree, r.area_id, locale)} locale={locale} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

async function TenancyCard({ row: r, area, locale }: { row: MyTenancyRow; area: string; locale: string }) {
  const [t, tEnum] = await Promise.all([getTranslations("Tenancy"), getTranslations("Enums")]);
  return (
    <Link
      href={`/dashboard/tenancies/${r.id}`}
      className="flex items-center gap-4 rounded-xl border bg-card p-4 shadow-sm transition-colors outline-none hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
      data-testid="my-tenancy-card"
    >
      <span className="hidden aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-md border bg-muted sm:block">
        {r.cover_path ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl(r.cover_path)} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <span className="grid size-full place-items-center text-muted-foreground">
            <ImageOff className="size-5" aria-hidden />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold break-words">{t("heading", { label: r.unit_label, building: r.building_name })}</span>
          <Badge variant={r.status === "active" ? "success" : "muted"}>{tEnum(`tenancyStatus.${r.status}`)}</Badge>
        </span>
        <span className="flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          {area}
        </span>
        {r.landlord_name && <span className="text-sm">{t("landlordLine", { name: r.landlord_name })}</span>}
        <span className="text-sm text-muted-foreground">
          {t("perMonth", { rent: formatTaka(r.monthly_rent, locale) })} ·{" "}
          {r.status === "active"
            ? t("since", { date: formatDate(r.start_date, locale) })
            : t("endedOn", { date: formatDate(r.ended_on ?? r.start_date, locale) })}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
