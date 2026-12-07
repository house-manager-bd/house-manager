import type { Metadata } from "next";
import {
  ArrowLeft,
  CircleCheck,
  CircleX,
  ExternalLink,
  Hammer,
  History,
  ImageIcon,
  MapPin,
  MessageSquareText,
  MessagesSquare,
  Undo2,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth";
import { areaLabel, getLocationTree } from "@/lib/data/locations";
import { getMaintenanceDetails, getMaintenanceNewestUnread } from "@/lib/data/maintenance";
import { formatDateTime, formatNumber } from "@/lib/format";
import { isOpenStatus } from "@/lib/maintenance";
import { cn, nameInitials } from "@/lib/utils";
import type { MaintenanceUpdateRow } from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FormSuccessStatic } from "@/components/ui/success-note";
import { MaintenancePriorityBadge, MaintenanceStatusBadge } from "@/components/maintenance/maintenance-badges";
import { MarkMaintenanceNotificationsRead } from "@/components/maintenance/mark-read";
import { UpdateMaintenanceForm } from "@/components/maintenance/update-form";
import { WithdrawMaintenanceForm } from "@/components/maintenance/withdraw-form";
import { PhoneLinks } from "@/components/requests/phone-links";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Maintenance");
  return { title: t("pageTitle"), robots: { index: false } };
}

const EVENT: Record<MaintenanceUpdateRow["status"], { icon: LucideIcon; tone: string }> = {
  in_progress: { icon: Hammer, tone: "bg-secondary text-secondary-foreground" },
  done: { icon: CircleCheck, tone: "bg-primary/10 text-primary" },
  declined: { icon: CircleX, tone: "bg-destructive/10 text-destructive" },
  withdrawn: { icon: Undo2, tone: "bg-muted text-muted-foreground" },
};

/**
 * One maintenance request (H3), for its tenancy's tenant and landlord side
 * (everybody else, admins included, gets "page not found": it shows the
 * unit, photos and the tenant's number). The landlord side answers here;
 * the tenant can withdraw it while nobody has answered.
 */
export default async function MaintenanceRequestPage({
  params,
  searchParams,
}: PageProps<"/[locale]/dashboard/maintenance/[maintenanceId]">) {
  const [{ maintenanceId }, { done }] = await Promise.all([params, searchParams]);
  const [t, tEnum, locale, user, tree, details] = await Promise.all([
    getTranslations("Maintenance"),
    getTranslations("Enums"),
    getLocale(),
    getCurrentUser(),
    getLocationTree(),
    getMaintenanceDetails(maintenanceId),
  ]);
  if (!user || !details) notFound();
  const { info, updates, photoUrls } = details;
  const newestUnread = await getMaintenanceNewestUnread(info.id);
  const asTenant = info.my_side === "tenant";
  const tenantName = info.tenant_name?.trim() || t("member");
  const area = areaLabel(tree, info.area_id, locale);
  const where = [
    t("where", { unit: info.unit_label, building: info.building_name }),
    info.floor_no !== null ? t("floor", { floor: formatNumber(info.floor_no, locale) }) : null,
    area,
  ]
    .filter(Boolean)
    .join(", ");

  function eventTitle(u: MaintenanceUpdateRow, index: number) {
    if (u.status === "in_progress") {
      // The first in_progress starts the work; later ones are progress notes.
      const earlier = updates.slice(0, index).some((x) => x.status === "in_progress");
      return earlier ? t("eventProgress") : t("eventStarted");
    }
    if (u.status === "done") return t("eventDone");
    if (u.status === "declined") return t("eventDeclined");
    return t("eventWithdrawn");
  }

  return (
    <div className="flex flex-col gap-6" data-testid="maintenance-page">
      {newestUnread && <MarkMaintenanceNotificationsRead id={info.id} newest={newestUnread} />}

      <Link
        href={asTenant ? `/dashboard/tenancies/${info.tenancy_id}#maintenance` : "/dashboard/maintenance"}
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {asTenant ? t("backTenancy") : t("backList")}
      </Link>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2" data-testid="maintenance-status">
          <MaintenanceStatusBadge status={info.status} />
          {isOpenStatus(info.status) && <MaintenancePriorityBadge priority={info.priority} />}
        </div>
        <h1 className="text-2xl font-bold break-words sm:text-3xl">{tEnum(`maintenanceCategory.${info.category}`)}</h1>
        <p className="flex items-start gap-1 text-muted-foreground">
          <MapPin className="mt-1 size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{where}</span>
        </p>
      </div>

      {done === "raised" && asTenant && <FormSuccessStatic title={t("doneRaised")} body={t("doneRaisedBody")} />}
      {done === "updated" && !asTenant && <FormSuccessStatic title={t("doneUpdated")} body={t("doneUpdatedBody")} />}
      {done === "withdrawn" && info.status === "withdrawn" && (
        <FormSuccessStatic title={t("doneWithdrawn")} body={t("doneWithdrawnBody")} />
      )}

      <section
        aria-labelledby="maintenance-problem"
        className={cn(
          "flex flex-col gap-3 rounded-xl border p-5",
          isOpenStatus(info.status) && info.priority === "urgent"
            ? "border-destructive/40 bg-destructive/5"
            : "border-accent/50 bg-accent/5",
        )}
      >
        <h2 id="maintenance-problem" className="flex items-center gap-2 font-semibold">
          <Wrench className="size-5 text-amber-700" aria-hidden />
          {t("problemTitle")}
        </h2>
        <p className="break-words whitespace-pre-line" data-testid="maintenance-description">
          {info.description}
        </p>
        {info.status === "open" && (
          <p className="text-sm">{asTenant ? t("waitingTenant") : t("waitingLandlord")}</p>
        )}
      </section>

      {info.photo_paths.length > 0 && (
        <section aria-labelledby="maintenance-photos" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          <h2 id="maintenance-photos" className="flex items-center gap-2 font-semibold">
            <ImageIcon className="size-5 text-muted-foreground" aria-hidden />
            {t("photosTitle")}
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="maintenance-photos">
            {photoUrls.map((url, i) => (
              <li key={info.photo_paths[i]}>
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block overflow-hidden rounded-lg border outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    aria-label={t("photoOpen", { number: formatNumber(i + 1, locale) })}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={t("photoAlt", { number: formatNumber(i + 1, locale) })}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  </a>
                ) : (
                  <p className="grid aspect-[4/3] place-items-center rounded-lg border border-dashed p-2 text-center text-xs text-muted-foreground">
                    {t("photoUnavailable")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!asTenant && (
        <section aria-labelledby="maintenance-tenant" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <h2 id="maintenance-tenant" className="flex items-center gap-2 font-semibold">
            <UserRound className="size-5 text-muted-foreground" aria-hidden />
            {t("tenantTitle")}
          </h2>
          <div className="flex items-center gap-3">
            <Avatar className="size-12">
              {info.tenant_avatar && <AvatarImage src={info.tenant_avatar} alt="" />}
              <AvatarFallback>{nameInitials(tenantName)}</AvatarFallback>
            </Avatar>
            <span className="font-medium break-words">{tenantName}</span>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">{t("phone")}</span>
            {info.tenant_phone ? (
              <PhoneLinks phone={info.tenant_phone} />
            ) : (
              <p className="text-sm text-muted-foreground">{t("noPhone")}</p>
            )}
          </div>
        </section>
      )}

      <section aria-labelledby="maintenance-history" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 id="maintenance-history" className="flex items-center gap-2 font-semibold">
          <History className="size-5 text-muted-foreground" aria-hidden />
          {t("historyTitle")}
        </h2>
        <ol className="flex flex-col gap-4" data-testid="maintenance-history">
          <li className="flex gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent/15 text-amber-700">
              <Wrench className="size-4" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium">{t("eventReported")}</span>
              <span className="text-xs text-muted-foreground">
                {t("eventBy", { name: info.raised_by_name?.trim() || tenantName, moment: formatDateTime(info.created_at, locale) })}
              </span>
            </span>
          </li>
          {updates.map((u, i) => {
            const look = EVENT[u.status];
            const Icon = look.icon;
            return (
              <li key={u.id} className="flex gap-3" data-testid="maintenance-event">
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", look.tone)}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-medium">{eventTitle(u, i)}</span>
                  {u.note && (
                    <span className="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                      <MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 break-words whitespace-pre-line">{u.note}</span>
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {t("eventBy", { name: u.by_name?.trim() || t("member"), moment: formatDateTime(u.created_at, locale) })}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {info.can_update && (
        <UpdateMaintenanceForm key={`${info.status}-${info.updated_at}`} id={info.id} status={info.status} tenantName={tenantName} />
      )}
      {info.can_withdraw && <WithdrawMaintenanceForm id={info.id} />}

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link href={`/dashboard/tenancies/${info.tenancy_id}`}>
            <ExternalLink aria-hidden />
            {t("tenancyLink")}
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/dashboard/requests/${info.request_id}`}>
            <MessagesSquare aria-hidden />
            {t("threadLink")}
          </Link>
        </Button>
      </div>
    </div>
  );
}
