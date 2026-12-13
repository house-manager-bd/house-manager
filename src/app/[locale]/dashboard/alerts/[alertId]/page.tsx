import type { Metadata } from "next";
import { ArrowLeft, MapPin, MessageSquareText, Phone, ShieldCheck, UsersRound } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { EMERGENCY_NUMBER } from "@/lib/board";
import { areaLabel, getLocationTree } from "@/lib/data/locations";
import { getAlert, getBoardNewestUnread } from "@/lib/data/board";
import { formatDateTime, formatTime } from "@/lib/format";
import { cn, nameInitials } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormSuccessStatic } from "@/components/ui/success-note";
import { AlertSafeButton } from "@/components/board/alert-safe-button";
import { ALERT_ICON } from "@/components/board/board-look";
import { CloseAlertForm } from "@/components/board/close-alert-form";
import { MarkBoardRead } from "@/components/board/mark-board-read";
import { PhoneLinks } from "@/components/requests/phone-links";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Alert");
  return { title: t("pageTitle"), robots: { index: false } };
}

/**
 * One emergency alert (H6), for everyone it was sent to and the building's
 * landlord side (everybody else, admins included, gets "page not found").
 * While it is open: 999, "I am safe" and the list of who is safe; the
 * sender or the landlord side closes it.
 */
export default async function AlertPage({ params, searchParams }: PageProps<"/[locale]/dashboard/alerts/[alertId]">) {
  const [{ alertId }, { done }] = await Promise.all([params, searchParams]);
  const [t, tEnum, locale, tree, details] = await Promise.all([
    getTranslations("Alert"),
    getTranslations("Enums"),
    getLocale(),
    getLocationTree(),
    getAlert(alertId),
  ]);
  if (!details) notFound();
  const { info, members } = details;
  const newestUnread = await getBoardNewestUnread("alert", info.id);
  const open = info.state === "open";
  const Icon = ALERT_ICON[info.kind];
  const sender = info.raised_by_name?.trim() || t("member");
  const safe = members.filter((m) => m.safe_at);
  const waiting = members.filter((m) => !m.safe_at);

  return (
    <div className="flex flex-col gap-6" data-testid="alert-page">
      {newestUnread && <MarkBoardRead kind="alert" id={info.id} newest={newestUnread} />}

      <Link href="/dashboard/notices" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>

      {done === "sent" && <FormSuccessStatic title={t("doneSent")} body={t("doneSentBody")} />}
      {done === "joined" && <FormSuccessStatic title={t("doneJoined")} body={t("doneJoinedBody")} />}
      {done === "closed" && !open && <FormSuccessStatic title={t("doneClosed")} body={t("doneClosedBody")} />}

      <section
        aria-labelledby="alert-heading"
        className={cn(
          "flex flex-col gap-3 rounded-xl border p-5",
          open ? "border-destructive bg-destructive/10" : "bg-card",
        )}
        data-testid="alert-card"
        data-state={info.state}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={open ? "default" : info.state === "all_clear" ? "success" : "muted"}
            className={cn(open && "bg-destructive text-white")}
            data-testid="alert-state"
          >
            {tEnum(`alertState.${info.state}`)}
          </Badge>
        </div>
        <h1 id="alert-heading" className="flex items-start gap-3 text-2xl font-bold break-words sm:text-3xl">
          <span
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-full",
              open ? "bg-destructive text-white" : "bg-muted text-muted-foreground",
            )}
          >
            <Icon className="size-6" aria-hidden />
          </span>
          <span className="min-w-0">{tEnum(`alertKind.${info.kind}`)}</span>
        </h1>
        <p className="flex items-start gap-1 text-foreground/80">
          <MapPin className="mt-1 size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">
            {info.building_name}, {areaLabel(tree, info.area_id, locale)}
          </span>
        </p>
        <p className="text-sm" data-testid="alert-sender">
          {info.raised_unit_label
            ? t("sentByUnit", { name: sender, unit: info.raised_unit_label, moment: formatDateTime(info.created_at, locale) })
            : t("sentBy", { name: sender, moment: formatDateTime(info.created_at, locale) })}
        </p>
        {info.place && (
          <p className="flex items-start gap-2 text-sm">
            <span className="font-medium">{t("placeTitle")}</span>
            <span className="min-w-0 break-words" data-testid="alert-place-text">
              {info.place}
            </span>
          </p>
        )}
        {info.note && (
          <p className="flex items-start gap-2 rounded-lg bg-background/70 px-3 py-2 text-sm">
            <MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 break-words whitespace-pre-line" data-testid="alert-note-text">
              {info.note}
            </span>
          </p>
        )}
        {!open && (
          <p className="rounded-lg border bg-background p-3 text-sm" data-testid="alert-closed">
            {info.state === "timed_out"
              ? t("timedOut")
              : t("closedBy", {
                  name: info.closed_by_name?.trim() || t("member"),
                  moment: info.closed_at ? formatDateTime(info.closed_at, locale) : "",
                })}
            {info.close_note && <span className="mt-1 block break-words whitespace-pre-line">{info.close_note}</span>}
          </p>
        )}
      </section>

      {open && (
        <section
          aria-labelledby="alert-999"
          className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-card p-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-col gap-1">
            <h2 id="alert-999" className="font-semibold text-destructive">
              {t("call999Title")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("call999Body")}</p>
          </div>
          <Button asChild variant="destructive" size="lg" className="w-fit">
            <a href={`tel:${EMERGENCY_NUMBER}`}>
              <Phone aria-hidden />
              {t("call999")}
            </a>
          </Button>
        </section>
      )}

      {open && info.is_member && <AlertSafeButton key={info.my_safe_at ?? "none"} alertId={info.id} safeAt={info.my_safe_at} />}

      <section aria-labelledby="alert-list" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
        <div className="flex flex-col gap-1">
          <h2 id="alert-list" className="flex items-center gap-2 font-semibold">
            <UsersRound className="size-5 text-muted-foreground" aria-hidden />
            {t("listTitle")}
          </h2>
          <p className="text-sm font-medium" data-testid="alert-safe-summary">
            {t("listSummary", { safe: info.members_safe, total: info.members_total })}
          </p>
        </div>
        <ul className="flex flex-col divide-y rounded-lg border" data-testid="alert-members">
          {[...waiting, ...safe].map((m) => {
            const name = m.full_name?.trim() || t("member");
            return (
              <li key={m.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3" data-testid="alert-member" data-safe={m.safe_at ? "true" : "false"}>
                <Avatar className="size-9">
                  {m.avatar_url && <AvatarImage src={m.avatar_url} alt="" />}
                  <AvatarFallback>{nameInitials(name)}</AvatarFallback>
                </Avatar>
                <span className="flex min-w-[8rem] flex-1 flex-col">
                  <span className="font-medium break-words">
                    {name}
                    {m.is_me ? ` ${t("you")}` : ""}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {m.side === "landlord" ? t("sideLandlord") : t("unitLine", { unit: m.unit_label ?? "" })}
                  </span>
                </span>
                {m.safe_at ? (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                    <ShieldCheck className="size-3.5" aria-hidden />
                    {t("safeAt", { time: formatTime(m.safe_at, locale) })}
                  </span>
                ) : (
                  <Badge variant={open ? "warning" : "muted"} className="shrink-0">
                    {t("noAnswer")}
                  </Badge>
                )}
                {m.phone && !m.is_me && (
                  <div className="basis-full pl-12">
                    <PhoneLinks phone={m.phone} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {info.can_close && <CloseAlertForm alertId={info.id} />}
    </div>
  );
}
