import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cutPhase, periodValues } from "@/lib/board";
import { formatShortMoment, formatTaka } from "@/lib/format";
import { formatMonth } from "@/lib/rent";
import { cn } from "@/lib/utils";
import type { NoticeListRow } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { NOTICE_ICON } from "./board-look";

/**
 * H6: a building's notices, newest first, each opening its page. Tenants see
 * a New badge until they open one; the landlord side sees how many read it,
 * and the notices that were taken down.
 */
export function NoticeRows({ rows, asLandlord }: { rows: NoticeListRow[]; asLandlord: boolean }) {
  const t = useTranslations("Board");
  const locale = useLocale();

  function heading(n: NoticeListRow) {
    if (n.kind === "general") return n.title ?? "";
    if (n.kind === "rent_change") return t("rentHeading", { unit: n.rent_unit_label ?? "" });
    return t(`cutHeading.${n.kind}`);
  }

  function subline(n: NoticeListRow) {
    if (n.kind === "rent_change" && n.new_rent !== null && n.from_month) {
      return t("rentLine", { rent: formatTaka(n.new_rent, locale), month: formatMonth(n.from_month, locale) });
    }
    if (n.starts_at && n.ends_at) return t("period", periodValues(n.starts_at, n.ends_at, locale));
    return n.body ?? "";
  }

  return (
    <ul className="flex flex-col divide-y rounded-lg border" data-testid="notice-rows">
      {rows.map((n) => {
        const Icon = NOTICE_ICON[n.kind];
        const unread = !asLandlord && !n.my_read_at;
        const over = n.starts_at && n.ends_at ? cutPhase(n.starts_at, n.ends_at) === "over" : false;
        const now = n.starts_at && n.ends_at ? cutPhase(n.starts_at, n.ends_at) === "now" : false;
        return (
          <li key={n.id}>
            <Link
              href={`/dashboard/notices/${n.id}`}
              className={cn(
                "flex items-start gap-3 px-4 py-3 outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset",
                unread && "bg-primary/5",
              )}
              data-testid="notice-row"
              data-notice-kind={n.kind}
            >
              <span
                className={cn(
                  "mt-0.5 grid size-9 shrink-0 place-items-center rounded-full",
                  n.removed_at || over
                    ? "bg-muted text-muted-foreground"
                    : n.kind === "general"
                      ? "bg-secondary text-secondary-foreground"
                      : "bg-accent/15 text-amber-700",
                )}
              >
                <Icon className="size-4.5" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className={cn("min-w-0 break-words", unread ? "font-semibold" : "font-medium")}>{heading(n)}</span>
                  {unread && <Badge variant="warning">{t("unread")}</Badge>}
                  {now && !n.removed_at && <Badge variant="warning">{t("phaseNow")}</Badge>}
                  {over && !n.removed_at && <Badge variant="muted">{t("phaseOver")}</Badge>}
                  {n.removed_at && <Badge variant="muted">{t("takenDown")}</Badge>}
                </span>
                <span className="line-clamp-2 text-sm break-words text-foreground/85">{subline(n)}</span>
                <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                  <span>{t("postedBy", { name: n.posted_by_name?.trim() || t("member"), moment: formatShortMoment(n.created_at, locale) })}</span>
                  {asLandlord && n.recipients_total !== null && (
                    <span data-testid="notice-row-read">
                      {t("readBy", { read: n.recipients_read ?? 0, total: n.recipients_total })}
                    </span>
                  )}
                  {asLandlord && n.audience === "units" && n.unit_labels && (
                    <span>{t("audienceUnits", { units: n.unit_labels.join(", ") })}</span>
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
