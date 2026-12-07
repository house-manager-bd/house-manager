import { ArrowRight, Wrench } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { MaintenanceRow, TenancyInfoRow } from "@/types/database";
import { MaintenanceRows } from "./maintenance-rows";
import { RaiseMaintenanceForm } from "./raise-form";

/**
 * Maintenance on the tenancy page and My home (H3): the tenancy's requests,
 * and for the tenant of an active tenancy the Report a problem form. The
 * landlord side answers each one on its own page.
 */
export function MaintenanceSection({
  info,
  rows,
  userId,
  canRaise,
}: {
  info: TenancyInfoRow;
  rows: MaintenanceRow[];
  userId: string;
  /** The tenant of an active tenancy, not suspended. */
  canRaise: boolean;
}) {
  const t = useTranslations("Maintenance");
  const asTenant = info.my_side === "tenant";
  const tenantName = info.tenant_name?.trim() || t("member");
  const landlordName = info.landlord_name?.trim() || t("member");

  return (
    <section
      id="maintenance"
      aria-labelledby="tenancy-maintenance"
      className="flex scroll-mt-24 flex-col gap-4 rounded-xl border bg-card p-5"
      data-testid="maintenance-section"
    >
      <div className="flex flex-col gap-1">
        <h2 id="tenancy-maintenance" className="flex items-center gap-2 font-semibold">
          <Wrench className="size-5 text-primary" aria-hidden />
          {t("sectionTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {asTenant
            ? info.status === "active"
              ? t("sectionBodyTenant")
              : t("sectionEndedTenant")
            : t("sectionBodyLandlord", { name: tenantName })}
        </p>
      </div>

      {canRaise && <RaiseMaintenanceForm tenancyId={info.id} userId={userId} landlordName={landlordName} />}

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      ) : (
        <MaintenanceRows rows={rows} />
      )}

      {!asTenant && (
        <Link
          href="/dashboard/maintenance"
          className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline"
        >
          {t("allLink")}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </section>
  );
}
