import type { Metadata } from "next";
import { ArrowLeft, Phone, Siren } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { EMERGENCY_NUMBER } from "@/lib/board";
import { getBoardBuildings } from "@/lib/data/board";
import { getCurrentProfile } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertForm } from "@/components/board/alert-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Alert");
  return { title: t("newTitle"), robots: { index: false } };
}

/**
 * Sending an emergency alert (H6) for one building (?building=), by any of
 * its members: the landlord side or a tenant with an active tenancy there.
 * 999 comes first on the page.
 */
export default async function NewAlertPage({ searchParams }: PageProps<"/[locale]/dashboard/alerts/new">) {
  const { building } = await searchParams;
  const [t, buildings, profile] = await Promise.all([getTranslations("Alert"), getBoardBuildings(), getCurrentProfile()]);
  const b = buildings.find((x) => x.building_id === building);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/dashboard/notices" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
          <Siren className="size-7 shrink-0 text-destructive" aria-hidden />
          {t("newTitle")}
        </h1>
        {b && <p className="max-w-2xl text-muted-foreground">{t("newSubtitle", { building: b.building_name })}</p>}
      </div>

      <section
        aria-labelledby="call-999"
        className="flex flex-col gap-3 rounded-xl border border-destructive/50 bg-destructive/10 p-5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex flex-col gap-1">
          <h2 id="call-999" className="font-semibold text-destructive">
            {t("call999Title")}
          </h2>
          <p className="text-sm">{t("call999Body")}</p>
        </div>
        <Button asChild variant="destructive" size="lg" className="w-fit">
          <a href={`tel:${EMERGENCY_NUMBER}`} data-testid="alert-call-999">
            <Phone aria-hidden />
            {t("call999")}
          </a>
        </Button>
      </section>

      {!b || profile?.is_banned ? (
        <Card className="items-center py-12 text-center" data-testid="alert-not-allowed">
          <CardHeader className="w-full justify-items-center">
            <CardTitle className="text-base font-medium">{b ? t("suspended") : t("notMember")}</CardTitle>
          </CardHeader>
        </Card>
      ) : (
        <AlertForm buildingId={b.building_id} buildingName={b.building_name} />
      )}
    </div>
  );
}
