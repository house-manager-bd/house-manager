import type { Metadata } from "next";
import { ArrowLeft, CalendarClock, Eye, HandCoins, MapPin, MessageSquareText, UsersRound } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { cutPhase, daysBetween, periodValues } from "@/lib/board";
import { areaLabel, getLocationTree } from "@/lib/data/locations";
import { getBoardNewestUnread, getNotice, getNoticeReaders } from "@/lib/data/board";
import { dhakaDay, formatDate, formatDateTime, formatTaka } from "@/lib/format";
import { formatMonth } from "@/lib/rent";
import { cn, nameInitials } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormSuccessStatic } from "@/components/ui/success-note";
import { NOTICE_ICON } from "@/components/board/board-look";
import { MarkBoardRead } from "@/components/board/mark-board-read";
import { RemoveNoticeButton } from "@/components/board/remove-notice-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Board");
  return { title: t("noticeTitle"), robots: { index: false } };
}

/**
 * One notice (H6), for the building's landlord side and the tenants it
 * reached (everybody else, admins included, gets "page not found"). Opening
 * it marks it read. The landlord side sees who has read it, and takes it
 * down here (not a rent change).
 */
export default async function NoticePage({ params, searchParams }: PageProps<"/[locale]/dashboard/notices/[noticeId]">) {
  const [{ noticeId }, { done }] = await Promise.all([params, searchParams]);
  const [t, tEnum, locale, tree, notice] = await Promise.all([
    getTranslations("Board"),
    getTranslations("Enums"),
    getLocale(),
    getLocationTree(),
    getNotice(noticeId),
  ]);
  if (!notice) notFound();
  const asLandlord = notice.my_side === "landlord";
  const [readers, newestUnread] = await Promise.all([
    asLandlord ? getNoticeReaders(notice.id) : Promise.resolve([]),
    getBoardNewestUnread("notice", notice.id),
  ]);
  const needsMark = newestUnread ?? (!asLandlord && !notice.my_read_at ? "copy" : null);
  const Icon = NOTICE_ICON[notice.kind];
  const removedForTenant = !asLandlord && notice.removed_at !== null;
  const phase = notice.starts_at && notice.ends_at ? cutPhase(notice.starts_at, notice.ends_at) : null;
  const heading =
    notice.kind === "general"
      ? (notice.title ?? t("noticeTitle"))
      : notice.kind === "rent_change"
        ? t("rentHeading", { unit: notice.rent_unit_label ?? "" })
        : t(`cutHeading.${notice.kind}`);
  const poster = notice.posted_by_name?.trim() || t("member");
  const audience =
    notice.audience === "tenancy"
      ? t("audienceTenancy", { unit: notice.rent_unit_label ?? "" })
      : notice.audience === "units"
        ? notice.unit_labels
          ? t("audienceUnits", { units: notice.unit_labels.join(", ") })
          : t("audienceSome")
        : t("audienceAll");
  const daysGiven = notice.from_month ? daysBetween(dhakaDay(notice.created_at), notice.from_month) : 0;

  return (
    <div className="flex flex-col gap-6" data-testid="notice-page">
      {needsMark && (
        <MarkBoardRead
          kind="notice"
          id={notice.id}
          newest={needsMark}
          refresh={!asLandlord && !notice.my_read_at}
        />
      )}

      <Link href="/dashboard/notices" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1.5">
            <Icon className="size-3.5" aria-hidden />
            {tEnum(`noticeKind.${notice.kind}`)}
          </Badge>
          {phase === "upcoming" && <Badge variant="default">{t("phaseUpcoming")}</Badge>}
          {phase === "now" && <Badge variant="warning">{t("phaseNow")}</Badge>}
          {phase === "over" && <Badge variant="muted">{t("phaseOver")}</Badge>}
          {notice.removed_at && <Badge variant="muted">{t("takenDown")}</Badge>}
        </div>
        <h1 className="text-2xl font-bold break-words sm:text-3xl" data-testid="notice-heading">
          {removedForTenant ? t("noticeTitle") : heading}
        </h1>
        <p className="flex items-start gap-1 text-muted-foreground">
          <MapPin className="mt-1 size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">
            {notice.building_name}, {areaLabel(tree, notice.area_id, locale)}
          </span>
        </p>
        <p className="text-sm text-muted-foreground" data-testid="notice-meta">
          {t("metaPosted", { name: poster, moment: formatDateTime(notice.created_at, locale) })}
        </p>
      </div>

      {done === "posted" && asLandlord && (
        <FormSuccessStatic title={t("donePosted")} body={t("donePostedBody", { count: notice.recipients_total ?? 0 })} />
      )}
      {done === "rent" && asLandlord && <FormSuccessStatic title={t("doneRent")} body={t("doneRentBody")} />}
      {done === "removed" && asLandlord && notice.removed_at && (
        <FormSuccessStatic title={t("doneRemoved")} body={t("doneRemovedBody")} />
      )}

      {notice.removed_at && (
        <p className="rounded-lg border bg-muted/50 p-4 text-sm" data-testid="notice-removed">
          {asLandlord
            ? t("removedNote", {
                name: notice.removed_by_name?.trim() || t("member"),
                date: formatDate(dhakaDay(notice.removed_at), locale),
              })
            : t("removedNoteTenant", { date: formatDate(dhakaDay(notice.removed_at), locale) })}
        </p>
      )}

      {!removedForTenant && notice.starts_at && notice.ends_at && (
        <section
          aria-labelledby="notice-when"
          className={cn(
            "flex flex-col gap-2 rounded-xl border p-5",
            phase === "over" ? "bg-card" : "border-accent/50 bg-accent/5",
          )}
        >
          <h2 id="notice-when" className="flex items-center gap-2 font-semibold">
            <CalendarClock className="size-5 text-amber-700" aria-hidden />
            {t("whenTitle")}
          </h2>
          <p className="text-lg font-medium break-words" data-testid="notice-period">
            {t("period", periodValues(notice.starts_at, notice.ends_at, locale))}
          </p>
        </section>
      )}

      {!removedForTenant && notice.kind === "rent_change" && notice.new_rent !== null && notice.old_rent !== null && notice.from_month && (
        <section
          aria-labelledby="notice-rent"
          className="flex flex-col gap-4 rounded-xl border border-primary/30 bg-primary/5 p-5"
          data-testid="notice-rent"
        >
          <h2 id="notice-rent" className="flex items-center gap-2 font-semibold">
            <HandCoins className="size-5 text-primary" aria-hidden />
            {t("rentBoxTitle")}
          </h2>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{t("rentUnit")}</dt>
              <dd className="font-medium">
                {t("rentUnitValue", { unit: notice.rent_unit_label ?? "", name: notice.rent_tenant_name?.trim() || t("member") })}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{t("rentFrom")}</dt>
              <dd className="font-medium" data-testid="notice-rent-month">
                {formatMonth(notice.from_month, locale)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{t("rentOld")}</dt>
              <dd className="font-medium whitespace-nowrap">{formatTaka(notice.old_rent, locale)}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{t("rentNew")}</dt>
              <dd className="text-lg font-semibold whitespace-nowrap" data-testid="notice-rent-new">
                {formatTaka(notice.new_rent, locale)}
              </dd>
            </div>
          </dl>
          <div className="flex flex-col gap-1 text-sm">
            <span>{t("rentDays", { days: daysGiven })}</span>
            <span className="text-muted-foreground">
              {notice.notice_days_agreed !== null
                ? t("rentAgreed", { days: notice.notice_days_agreed })
                : t("rentNoAgreement")}
            </span>
            <span className="text-muted-foreground">{t("rentApplied")}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {(asLandlord ? notice.tenancy_id : notice.my_tenancy_id) && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/dashboard/tenancies/${asLandlord ? notice.tenancy_id : notice.my_tenancy_id}#bills`}>
                  {t("rentTenancyLink")}
                </Link>
              </Button>
            )}
            {!asLandlord && (
              <Link href="/rights" className="text-sm underline underline-offset-2 hover:text-foreground">
                {t("rightsLink")}
              </Link>
            )}
          </div>
        </section>
      )}

      {!removedForTenant && notice.body && (
        <section aria-labelledby="notice-body" className="flex flex-col gap-2 rounded-xl border bg-card p-5">
          <h2 id="notice-body" className="flex items-center gap-2 font-semibold">
            <MessageSquareText className="size-5 text-muted-foreground" aria-hidden />
            {notice.kind === "general" ? t("textTitle") : t("noteTitle")}
          </h2>
          <p className="break-words whitespace-pre-line" data-testid="notice-text">
            {notice.body}
          </p>
        </section>
      )}

      {asLandlord && (
        <section aria-labelledby="notice-readers" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          <div className="flex flex-col gap-1">
            <h2 id="notice-readers" className="flex items-center gap-2 font-semibold">
              <UsersRound className="size-5 text-muted-foreground" aria-hidden />
              {t("readersTitle")}
            </h2>
            <p className="text-sm text-muted-foreground">{audience}</p>
            <p className="text-sm font-medium" data-testid="notice-read-summary">
              {t("readBy", { read: notice.recipients_read ?? 0, total: notice.recipients_total ?? 0 })}
            </p>
          </div>
          <ul className="flex flex-col divide-y rounded-lg border" data-testid="notice-readers">
            {readers.map((r) => {
              const name = r.full_name?.trim() || t("member");
              return (
                <li key={r.user_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3" data-testid="notice-reader">
                  <Avatar className="size-9">
                    {r.avatar_url && <AvatarImage src={r.avatar_url} alt="" />}
                    <AvatarFallback>{nameInitials(name)}</AvatarFallback>
                  </Avatar>
                  <span className="flex min-w-[8rem] flex-1 flex-col">
                    <span className="font-medium break-words">{name}</span>
                    <span className="text-xs text-muted-foreground">
                      {t("unitLine", { unit: r.unit_label })}
                      {r.tenancy_status !== "active" ? ` (${t("readerEnded")})` : ""}
                    </span>
                  </span>
                  {r.read_at ? (
                    <span className="flex items-center gap-1 pl-12 text-xs text-primary sm:pl-0" data-read="true">
                      <Eye className="size-3.5" aria-hidden />
                      {t("readerRead", { moment: formatDateTime(r.read_at, locale) })}
                    </span>
                  ) : (
                    <Badge variant="muted" className="ml-12 sm:ml-0" data-read="false">
                      {t("readerUnread")}
                    </Badge>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {notice.can_remove && <RemoveNoticeButton noticeId={notice.id} />}
    </div>
  );
}
