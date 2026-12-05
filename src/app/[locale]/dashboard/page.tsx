import type { Metadata } from "next";
import {
  ArrowRight,
  BadgeCheck,
  Ban,
  Building2,
  CalendarCheck,
  CalendarClock,
  Handshake,
  Heart,
  House,
  Inbox,
  Megaphone,
  MessagesSquare,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserRoundPen,
  UserRoundPlus,
  Users,
  Wrench,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentPrivateProfile, getCurrentProfile, getCurrentUser, isAdminProfile } from "@/lib/auth";
import { getAdminCounts } from "@/lib/data/admin";
import { getMyListings } from "@/lib/data/listings";
import { getManagedMaintenanceCounts } from "@/lib/data/maintenance";
import { getUnreadMessageCount } from "@/lib/data/messages";
import { getMyBuildings } from "@/lib/data/properties";
import { getInbox, getMyRequests } from "@/lib/data/requests";
import { getSavedListings } from "@/lib/data/saved";
import { getMyBuildingInvites } from "@/lib/data/team";
import { getManagedTenancies, getMyActiveTenancyCount } from "@/lib/data/tenancies";
import { getMyUpcomingViewings } from "@/lib/data/viewings";
import { formatTime, formatVisitDayShort } from "@/lib/format";
import { manageState } from "@/lib/listing-manage";
import { OPEN_STATUSES } from "@/lib/validation/request";
import { SUPPORT_EMAIL } from "@/lib/site";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ModeSwitchButton } from "@/components/dashboard/mode-switch-button";
import { LiveRefresh } from "@/components/messages/live-refresh";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Nav");
  return { title: t("dashboard"), robots: { index: false } };
}

export default async function DashboardPage() {
  const t = await getTranslations("Dashboard");
  const [user, profile, privateProfile] = await Promise.all([
    getCurrentUser(),
    getCurrentProfile(),
    getCurrentPrivateProfile(),
  ]);
  if (!user || !profile?.default_mode) return null; // The layout redirects first.

  const mode = profile.default_mode;
  const [buildings, ads, inbox] =
    mode === "host" ? await Promise.all([getMyBuildings(user.id), getMyListings(user.id), getInbox()]) : [[], [], []];
  const newRequests = inbox.reduce((sum, row) => sum + row.pending_count, 0);
  // F8: offers the landlord side made that wait for the member's answer.
  const offersWaiting = inbox.reduce((sum, row) => sum + row.offered_count, 0);
  const [myRequests, unreadMessages, invites, saved, tTeam, visits, tView, tEnum, locale, homes, tenancies, maintenance] = await Promise.all([
    mode === "seek" ? getMyRequests() : Promise.resolve([]),
    getUnreadMessageCount(),
    // F10: caretaker invitations (both modes) and saved ads (seekers).
    getMyBuildingInvites(),
    mode === "seek" ? getSavedListings() : Promise.resolve([]),
    getTranslations("Team"),
    // F11: coming visits, on both sides (a landlord may also be looking).
    getMyUpcomingViewings(5),
    getTranslations("Viewing"),
    getTranslations("Enums"),
    getLocale(),
    // H1: the member's own home (both modes) and, for landlords, their tenants.
    getMyActiveTenancyCount(user.id),
    mode === "host" ? getManagedTenancies() : Promise.resolve([]),
    // H3: maintenance requests still open on the member's tenancies.
    mode === "host" ? getManagedMaintenanceCounts() : Promise.resolve(null),
  ]);
  const activeTenants = tenancies.filter((r) => r.status === "active").length;
  // F10: live ads in their last 7 days (the reminder comes 3 days before).
  const expiringAds = ads.filter((a) => manageState(a).expiringSoon).length;
  const openRequests = myRequests.filter((r) => (OPEN_STATUSES as readonly string[]).includes(r.status)).length;
  const shortlistedFor = myRequests.filter((r) => r.status === "shortlisted").length;
  // F8: offers to answer within 48 hours, and places the member now rents.
  const offersToAnswer = myRequests.filter((r) => r.status === "offered").length;
  const confirmedPlaces = myRequests.filter((r) => r.status === "confirmed").length;
  const isAdmin = isAdminProfile(profile);
  const [tAdmin, adminCounts] = await Promise.all([
    getTranslations("Admin"),
    isAdmin ? getAdminCounts() : Promise.resolve(null),
  ]);
  const firstName = profile.full_name.trim().split(/\s+/)[0];
  const profileIncomplete =
    !profile.full_name.trim() || !profile.avatar_url || !privateProfile?.phone;

  // Shown in both modes: a landlord may also be looking for a place (F7).
  const unreadLink = unreadMessages > 0 && (
    <Link href="/dashboard/messages" className="flex items-center gap-2 font-semibold text-amber-800 hover:underline">
      <MessagesSquare className="size-4 text-muted-foreground" aria-hidden />
      {t("unreadMessagesCount", { count: unreadMessages })}
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      <LiveRefresh requests />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold sm:text-3xl">
          {firstName ? t("welcome", { name: firstName }) : t("welcomeNoName")}
        </h1>
        <p className="text-muted-foreground">
          {mode === "host" ? t("hostIntro") : t("seekIntro")}
        </p>
      </div>

      {profile.is_banned && (
        <Alert variant="destructive">
          <Ban aria-hidden />
          <span className="flex flex-col gap-1">
            <span className="font-semibold">{t("bannedTitle")}</span>
            <span className="text-foreground">{t("bannedBody")}</span>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="w-fit text-foreground underline underline-offset-2" dir="ltr">
              {SUPPORT_EMAIL}
            </a>
          </span>
        </Alert>
      )}

      {adminCounts && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" aria-hidden />
              {t("adminCardTitle")}
            </CardTitle>
            <CardDescription>{t("adminCardBody")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ul className="flex flex-col gap-1 text-sm">
              <li>{tAdmin("countReview", { count: adminCounts.review })}</li>
              <li>{tAdmin("countReported", { count: adminCounts.reported })}</li>
            </ul>
            <Button asChild variant="outline" className="w-fit">
              <Link href="/admin">
                {t("adminCardCta")}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {invites.length > 0 && (
        <Card className="border-accent/50 bg-accent/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserRoundPlus className="size-5 text-accent" aria-hidden />
              {tTeam("dashboardCardTitle")}
            </CardTitle>
            <CardDescription>{tTeam("dashboardCardBody", { count: invites.length })}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/dashboard/properties#invites">
                {tTeam("dashboardCardCta")}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {homes > 0 && (
        <Card className="border-primary/40 bg-primary/5" data-testid="dashboard-my-home">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <House className="size-5 text-primary" aria-hidden />
              {t("myHomeCardTitle")}
            </CardTitle>
            <CardDescription>{t("myHomeCardBody", { count: homes })}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/dashboard/home">
                {t("myHomeCardCta")}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {visits.length > 0 && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarCheck className="size-5 text-primary" aria-hidden />
              {tView("dashboardTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3" data-testid="dashboard-visits">
              {visits.map((v) => (
                <li key={v.slot_id}>
                  <Link href={`/dashboard/requests/${v.request_id}#visit`} className="flex items-start gap-3 hover:underline">
                    <span className="w-24 shrink-0 text-sm font-semibold text-primary">
                      {formatVisitDayShort(v.starts_at, locale)}
                      <span className="block font-normal text-foreground">{formatTime(v.starts_at, locale)}</span>
                    </span>
                    <span className="flex min-w-0 flex-col text-sm">
                      <span className="truncate font-medium">{v.listing_title ?? tEnum(`listingType.${v.listing_type}`)}</span>
                      <span className="text-muted-foreground">
                        {v.side === "seeker"
                          ? tView("dashboardSeeker")
                          : tView("dashboardLandlord", { name: v.member_name?.trim() || tView("member") })}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {profileIncomplete && (
        <Card className="border-accent/50 bg-accent/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserRoundPen className="size-5 text-accent" aria-hidden />
              {t("completeProfileTitle")}
            </CardTitle>
            <CardDescription>{t("completeProfileBody")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/dashboard/profile">
                {t("completeProfileCta")}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {mode === "host" ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="size-5 text-primary" aria-hidden />
                {t("hostStartTitle")}
              </CardTitle>
              <CardDescription>{t("nextStepsHost")}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1 text-sm">
                <Link href="/dashboard/properties" className="flex items-center gap-2 hover:underline">
                  <Building2 className="size-4 text-muted-foreground" aria-hidden />
                  {t("myPropertiesCount", { count: buildings.length })}
                </Link>
                <Link href="/dashboard/ads" className="flex items-center gap-2 hover:underline">
                  <Megaphone className="size-4 text-muted-foreground" aria-hidden />
                  {t("myAdsCount", { count: ads.length })}
                </Link>
                {expiringAds > 0 && (
                  <Link href="/dashboard/ads" className="flex items-center gap-2 font-semibold text-amber-800 hover:underline">
                    <CalendarClock className="size-4 text-muted-foreground" aria-hidden />
                    {t("expiringCount", { count: expiringAds })}
                  </Link>
                )}
                <Link
                  href="/dashboard/inbox"
                  className={`flex items-center gap-2 hover:underline ${newRequests > 0 ? "font-semibold text-amber-800" : ""}`}
                >
                  <Inbox className="size-4 text-muted-foreground" aria-hidden />
                  {t("newRequestsCount", { count: newRequests })}
                </Link>
                {offersWaiting > 0 && (
                  <Link href="/dashboard/inbox" className="flex items-center gap-2 hover:underline">
                    <Handshake className="size-4 text-muted-foreground" aria-hidden />
                    {t("offersWaitingCount", { count: offersWaiting })}
                  </Link>
                )}
                <Link href="/dashboard/tenants" className="flex items-center gap-2 hover:underline">
                  <Users className="size-4 text-muted-foreground" aria-hidden />
                  {t("tenantsCount", { count: activeTenants })}
                </Link>
                {maintenance && maintenance.open_count > 0 && (
                  <Link
                    href="/dashboard/maintenance"
                    className={`flex items-center gap-2 hover:underline ${maintenance.urgent_count > 0 ? "font-semibold text-destructive" : "font-semibold text-amber-800"}`}
                    data-testid="dashboard-maintenance"
                  >
                    <Wrench className="size-4 text-muted-foreground" aria-hidden />
                    <span>
                      {t("maintenanceOpenCount", { count: maintenance.open_count })}
                      {maintenance.urgent_count > 0 && <>{" "}({t("maintenanceUrgentCount", { count: maintenance.urgent_count })})</>}
                    </span>
                  </Link>
                )}
                {unreadLink}
              </div>
              <Button asChild className="w-fit">
                <Link href="/post">
                  {t("postAd")}
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="size-5 text-primary" aria-hidden />
                {t("nextStepsTitle")}
              </CardTitle>
              <CardDescription>{t("nextStepsSeek")}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1 text-sm">
                <Link href="/dashboard/requests" className="flex items-center gap-2 hover:underline">
                  <Send className="size-4 text-muted-foreground" aria-hidden />
                  {t("openRequestsCount", { count: openRequests })}
                </Link>
                {offersToAnswer > 0 && (
                  <Link href="/dashboard/requests" className="flex items-center gap-2 font-semibold text-amber-800 hover:underline">
                    <Handshake className="size-4 text-muted-foreground" aria-hidden />
                    {t("offersToAnswerCount", { count: offersToAnswer })}
                  </Link>
                )}
                {confirmedPlaces > 0 && (
                  <Link href="/dashboard/requests?tab=confirmed" className="flex items-center gap-2 text-primary hover:underline">
                    <BadgeCheck className="size-4" aria-hidden />
                    {t("confirmedPlacesCount", { count: confirmedPlaces })}
                  </Link>
                )}
                {shortlistedFor > 0 && (
                  <p className="font-medium text-primary">{t("shortlistedForCount", { count: shortlistedFor })}</p>
                )}
                <Link href="/dashboard/saved" className="flex items-center gap-2 hover:underline">
                  <Heart className="size-4 text-muted-foreground" aria-hidden />
                  {t("savedCount", { count: saved.length })}
                </Link>
                {unreadLink}
              </div>
              <Button asChild className="w-fit">
                <Link href="/ads">
                  <Search aria-hidden />
                  {t("searchAds")}
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>{t("switchCardTitle")}</CardTitle>
            <CardDescription>
              {mode === "host" ? t("switchCardHost") : t("switchCardSeek")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ModeSwitchButton mode={mode} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
