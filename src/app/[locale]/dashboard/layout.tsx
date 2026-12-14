import { redirect } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentProfile, getCurrentUser, isAdminProfile } from "@/lib/auth";
import { getBoardCounts, getOpenAlerts } from "@/lib/data/board";
import { getManagedMaintenanceCounts } from "@/lib/data/maintenance";
import { getUnreadMessageCount } from "@/lib/data/messages";
import { getMyOfferCount, getNewRequestCount } from "@/lib/data/requests";
import { getMyTenancyCount } from "@/lib/data/tenancies";
import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { AlertBanner } from "@/components/board/alert-banner";
import { AlertWatch } from "@/components/board/alert-watch";

export default async function DashboardLayout({
  children,
  params,
}: LayoutProps<"/[locale]/dashboard">) {
  const { locale } = await params;
  const lang = locale as "bn" | "en";
  const [user, profile] = await Promise.all([getCurrentUser(), getCurrentProfile()]);

  // The proxy already sends visitors to /login. This is a second guard.
  if (!user) return redirect({ href: "/login", locale: lang });

  // A signed-in user without a profile row (should not happen once the F1
  // migration has run). Redirecting to /login here would loop, so explain.
  if (!profile) {
    const t = await getTranslations("Errors");
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center text-muted-foreground">
        {t("generic")}
      </div>
    );
  }
  // Google sign-ups answer the mode question first.
  if (!profile.default_mode) return redirect({ href: "/onboarding", locale: lang });
  // Landlords see how many requests wait for an answer (F6), seekers how many
  // offers wait for theirs (F8), and everybody their unread messages (F7).
  // Notifications have the bell in the header (F9).
  // H1: "My home" shows while the member rents a place through the site;
  // since H2 also after it ended, for the ended tenancy and its receipts.
  // H3: landlords see how many maintenance requests nobody has answered yet.
  // H6: Notices shows unread notices and open alerts; open alerts also show
  // as a red banner over every dashboard page.
  const [newRequests, offers, unreadMessages, homes, maintenance, board, openAlerts] = await Promise.all([
    profile.default_mode === "host" ? getNewRequestCount() : Promise.resolve(0),
    profile.default_mode === "seek" ? getMyOfferCount(user.id) : Promise.resolve(0),
    getUnreadMessageCount(),
    getMyTenancyCount(user.id),
    profile.default_mode === "host" ? getManagedMaintenanceCounts() : Promise.resolve(null),
    getBoardCounts(),
    getOpenAlerts(),
  ]);
  const openIds = openAlerts
    .map((a) => `${a.id}:${a.my_safe_at ? 1 : 0}`)
    .sort()
    .join(",");

  return (
    // grid-cols-1 is minmax(0, 1fr): without it the single phone column grew
    // to the width of the menu strip (about 700px) and every page scrolled sideways.
    // H2: printing (a rent receipt) shows only the page itself, without the menu.
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:py-10 print:block print:max-w-none print:p-0">
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start print:hidden">
        <DashboardNav
          mode={profile.default_mode}
          isAdmin={isAdminProfile(profile)}
          badges={{
            requestsInbox: newRequests,
            myRequests: offers,
            maintenance: maintenance?.new_count ?? 0,
            notices: board.unread_notices + board.open_alerts,
          }}
          unreadMessages={unreadMessages}
          showMyHome={homes > 0}
          alertOpen={board.open_alerts > 0}
        />
      </aside>
      <div className="min-w-0">
        <AlertBanner alerts={openAlerts} />
        <AlertWatch userId={user.id} openIds={openIds} />
        {children}
      </div>
    </div>
  );
}
