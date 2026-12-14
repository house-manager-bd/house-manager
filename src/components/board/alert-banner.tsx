import { ChevronRight, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatShortMoment } from "@/lib/format";
import type { OpenAlertRow } from "@/types/database";
import { ALERT_ICON } from "./board-look";

/**
 * H6: the red banner over every dashboard page while an emergency alert the
 * member was told about (or sent) is open. Each alert links to its page.
 */
export function AlertBanner({ alerts }: { alerts: OpenAlertRow[] }) {
  const t = useTranslations("Alert");
  const tEnum = useTranslations("Enums");
  const locale = useLocale();
  if (alerts.length === 0) return null;

  return (
    <section aria-label={t("bannerLabel")} className="mb-6 flex flex-col gap-2 print:hidden" data-testid="alert-banner">
      {alerts.map((a) => {
        const Icon = ALERT_ICON[a.kind];
        const name = a.raised_by_name?.trim() || t("member");
        const moment = formatShortMoment(a.created_at, locale);
        return (
          <Link
            key={a.id}
            href={`/dashboard/alerts/${a.id}`}
            className="flex items-center gap-3 rounded-xl border border-destructive bg-destructive px-4 py-3 text-white shadow-sm outline-none hover:bg-destructive/90 focus-visible:ring-[3px] focus-visible:ring-destructive/40"
            data-testid="alert-banner-item"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15">
              <Icon className="size-5 motion-safe:animate-pulse" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-semibold break-words">
                {t("bannerTitle", { building: a.building_name, kind: tEnum(`alertKind.${a.kind}`) })}
              </span>
              <span className="text-sm break-words text-white/90">
                {a.raised_by_me
                  ? t("bannerByMe", { moment })
                  : a.raised_unit_label
                    ? t("bannerByUnit", { name, unit: a.raised_unit_label, moment })
                    : t("bannerBy", { name, moment })}
              </span>
              {a.my_safe_at && (
                <span className="flex items-center gap-1 text-xs text-white/90">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  {t("bannerSafe")}
                </span>
              )}
            </span>
            <span className="hidden shrink-0 text-sm font-medium sm:inline">{t("bannerOpen")}</span>
            <ChevronRight className="size-5 shrink-0" aria-hidden />
          </Link>
        );
      })}
    </section>
  );
}
