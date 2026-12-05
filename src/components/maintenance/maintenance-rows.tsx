import { ChevronRight, ImageIcon, Wrench } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { dhakaDay, formatDate } from "@/lib/format";
import { isOpenStatus } from "@/lib/maintenance";
import { cn } from "@/lib/utils";
import type { MaintenanceRow } from "@/types/database";
import { MaintenancePriorityBadge, MaintenanceStatusBadge } from "./maintenance-badges";

/**
 * A bordered list of maintenance requests (H3), each a link to its page:
 * the category, the start of the description, when it was reported (or
 * closed), the photos, an urgent badge and the status. Used on the tenancy
 * page, My home and the Maintenance page (with the unit and tenant line).
 */
export function MaintenanceRows({
  rows,
  subline,
}: {
  rows: MaintenanceRow[];
  /** An extra line per row (the unit and the tenant, on the Maintenance page). */
  subline?: (row: MaintenanceRow) => string | null;
}) {
  const t = useTranslations("Maintenance");
  const tEnum = useTranslations("Enums");
  const locale = useLocale();

  return (
    <ul className="flex flex-col divide-y rounded-lg border" data-testid="maintenance-rows">
      {rows.map((r) => {
        const open = isOpenStatus(r.status);
        const extra = subline?.(r);
        return (
          <li key={r.id}>
            <Link
              href={`/dashboard/maintenance/${r.id}`}
              className="flex items-start gap-3 px-3 py-3 outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
              data-testid="maintenance-row"
            >
              <span
                className={cn(
                  "mt-0.5 grid size-9 shrink-0 place-items-center rounded-full",
                  !open
                    ? "bg-muted text-muted-foreground"
                    : r.priority === "urgent"
                      ? "bg-destructive/10 text-destructive"
                      : "bg-accent/15 text-amber-700",
                )}
              >
                <Wrench className="size-4" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium break-words">{tEnum(`maintenanceCategory.${r.category}`)}</span>
                  {open && <MaintenancePriorityBadge priority={r.priority} />}
                  <MaintenanceStatusBadge status={r.status} />
                </span>
                {extra && <span className="text-sm break-words">{extra}</span>}
                <span className="line-clamp-2 text-sm break-words text-muted-foreground">{r.description}</span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {r.closed_at
                      ? t("closedOn", { date: formatDate(dhakaDay(r.closed_at), locale) })
                      : t("reportedOn", { date: formatDate(dhakaDay(r.created_at), locale) })}
                  </span>
                  {r.photo_count > 0 && (
                    <span className="flex items-center gap-1">
                      <ImageIcon className="size-3.5" aria-hidden />
                      {t("photoCount", { count: r.photo_count })}
                    </span>
                  )}
                </span>
              </span>
              <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
