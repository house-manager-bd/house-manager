import { HandCoins, Megaphone, Siren } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";

/**
 * H6: the building's notice board and emergency alert on an active
 * tenancy's page (and My home). The tenant opens the board or sends an
 * alert; the landlord side posts a notice to the building or gives this
 * tenant notice of a rent change.
 */
export function TenancyBoardCard({
  tenancyId,
  buildingId,
  buildingName,
  asTenant,
  otherName,
  canPost,
}: {
  tenancyId: string;
  buildingId: string;
  buildingName: string;
  asTenant: boolean;
  /** The landlord's name for the tenant, the tenant's for the landlord side. */
  otherName: string;
  /** The landlord side, not suspended. */
  canPost: boolean;
}) {
  const t = useTranslations("Board");
  const building = encodeURIComponent(buildingId);

  return (
    <section
      id="board"
      aria-labelledby="tenancy-board"
      className="flex scroll-mt-20 flex-col gap-4 rounded-xl border bg-card p-5"
      data-testid="tenancy-board-card"
    >
      <div className="flex flex-col gap-1">
        <h2 id="tenancy-board" className="flex items-center gap-2 font-semibold">
          <Megaphone className="size-5 text-muted-foreground" aria-hidden />
          {t("cardTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {asTenant
            ? t("cardBodyTenant", { name: otherName, building: buildingName })
            : t("cardBodyLandlord", { name: otherName, building: buildingName })}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {asTenant ? (
          <Button asChild variant="outline" size="sm">
            <Link href={`/dashboard/notices#building-${buildingId}`}>
              <Megaphone aria-hidden />
              {t("cardOpenBoard")}
            </Link>
          </Button>
        ) : (
          canPost && (
            <>
              <Button asChild variant="outline" size="sm">
                <Link href={`/dashboard/notices/new?building=${building}`} data-testid="tenancy-board-post">
                  <Megaphone aria-hidden />
                  {t("postOpen")}
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link
                  href={`/dashboard/notices/new?building=${building}&kind=rent_change&tenancy=${encodeURIComponent(tenancyId)}`}
                  data-testid="tenancy-board-rent"
                >
                  <HandCoins aria-hidden />
                  {t("cardRent")}
                </Link>
              </Button>
            </>
          )
        )}
        <Button
          asChild
          variant="outline"
          size="sm"
          className="border-destructive/40 text-destructive hover:text-destructive"
        >
          <Link href={`/dashboard/alerts/new?building=${building}`} data-testid="tenancy-board-alert">
            <Siren aria-hidden />
            {t("alertOpen")}
          </Link>
        </Button>
      </div>
    </section>
  );
}
