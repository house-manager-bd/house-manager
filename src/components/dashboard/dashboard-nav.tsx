"use client";

import {
  Building2,
  Heart,
  House,
  Inbox,
  LayoutDashboard,
  Megaphone,
  MessagesSquare,
  Search,
  Send,
  ShieldCheck,
  UserRound,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppMode } from "@/types/database";
import { useUnreadCount } from "@/components/messages/use-unread-count";
import { ModeSwitchButton } from "./mode-switch-button";

type Item = {
  key:
    | "overview"
    | "searchAds"
    | "myRequests"
    | "savedAds"
    | "myProperties"
    | "myAds"
    | "requestsInbox"
    | "messages"
    | "profile"
    | "admin"
    | "tenants"
    | "collection"
    | "maintenance"
    | "myHome"
    | "notices";
  icon: LucideIcon;
  /** Null until the feature that owns the page is built. */
  href: string | null;
};

// Each mode only shows what that person uses (plan section 1.2).
const MENUS: Record<AppMode, Item[]> = {
  seek: [
    { key: "overview", icon: LayoutDashboard, href: "/dashboard" },
    { key: "searchAds", icon: Search, href: "/ads" },
    { key: "myRequests", icon: Send, href: "/dashboard/requests" },
    { key: "messages", icon: MessagesSquare, href: "/dashboard/messages" },
    { key: "savedAds", icon: Heart, href: "/dashboard/saved" },
    { key: "profile", icon: UserRound, href: "/dashboard/profile" },
  ],
  host: [
    { key: "overview", icon: LayoutDashboard, href: "/dashboard" },
    { key: "myProperties", icon: Building2, href: "/dashboard/properties" },
    { key: "myAds", icon: Megaphone, href: "/dashboard/ads" },
    { key: "requestsInbox", icon: Inbox, href: "/dashboard/inbox" },
    // H1: everyone who rents through the member's ads.
    { key: "tenants", icon: Users, href: "/dashboard/tenants" },
    // H4: what each building's tenants owe and have paid this month.
    { key: "collection", icon: Wallet, href: "/dashboard/collection" },
    // H3: problems the tenants have reported.
    { key: "maintenance", icon: Wrench, href: "/dashboard/maintenance" },
    // H6: notices to the tenants and emergency alerts.
    { key: "notices", icon: Megaphone, href: "/dashboard/notices" },
    { key: "messages", icon: MessagesSquare, href: "/dashboard/messages" },
    { key: "profile", icon: UserRound, href: "/dashboard/profile" },
  ],
};

// H1: shown while the member rents a place through the site (both modes: a
// landlord may live as a tenant elsewhere). After the overview for seekers,
// before the profile for landlords.
const MY_HOME_ITEM: Item = { key: "myHome", icon: House, href: "/dashboard/home" };
// H6: for seekers, right after My home (their building's notices and alerts).
const NOTICES_ITEM: Item = { key: "notices", icon: Megaphone, href: "/dashboard/notices" };

function menuFor(mode: AppMode, showMyHome: boolean, isAdmin: boolean, alertOpen: boolean): Item[] {
  const items = [...MENUS[mode]];
  if (showMyHome) items.splice(mode === "seek" ? 1 : items.length - 1, 0, MY_HOME_ITEM);
  if (mode === "seek" && (showMyHome || alertOpen)) items.splice(showMyHome ? 2 : 1, 0, NOTICES_ITEM);
  return isAdmin ? [...items, ADMIN_ITEM] : items;
}

// Team admins also get a link to the admin pages (F5), in both modes.
const ADMIN_ITEM: Item = { key: "admin", icon: ShieldCheck, href: "/admin" };

/** One ad's requests (/dashboard/ads/id/requests) belong to the inbox, not to My ads. */
const AD_REQUESTS = /^\/dashboard\/ads\/[^/]+\/requests$/;
/** A request's thread (/dashboard/requests/id, F7): My requests for seekers, the inbox for landlords. */
const THREAD = /^\/dashboard\/requests\/[^/]+$/;
/** A tenancy's page (/dashboard/tenancies/id, H1): My home for seekers, Tenants for landlords. */
const TENANCY = /^\/dashboard\/tenancies\/[^/]+$/;
/** A maintenance request's page (/dashboard/maintenance/id, H3): My home for seekers, Maintenance for landlords. */
const MAINTENANCE = /^\/dashboard\/maintenance\/[^/]+$/;
/** An emergency alert's pages (/dashboard/alerts/..., H6) belong to Notices. */
const ALERTS = /^\/dashboard\/alerts(\/|$)/;

function isActive(key: Item["key"], href: string | null, pathname: string, mode: AppMode) {
  if (href === null) return false;
  if (AD_REQUESTS.test(pathname)) return key === "requestsInbox";
  if (THREAD.test(pathname)) return key === (mode === "host" ? "requestsInbox" : "myRequests");
  if (TENANCY.test(pathname)) return key === (mode === "host" ? "tenants" : "myHome");
  if (MAINTENANCE.test(pathname)) return key === (mode === "host" ? "maintenance" : "myHome");
  if (ALERTS.test(pathname)) return key === "notices";
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/"));
}

export function DashboardNav({
  mode,
  isAdmin = false,
  badges = {},
  unreadMessages = 0,
  showMyHome = false,
  alertOpen = false,
}: {
  mode: AppMode;
  isAdmin?: boolean;
  /** H1: the member holds a tenancy (since H2 an ended one too), so "My home" shows. */
  showMyHome?: boolean;
  /**
   * Counts shown next to menu items: new requests in the inbox (F6), offers to
   * answer in My requests (F8), maintenance requests nobody answered yet (H3).
   */
  badges?: Partial<Record<Item["key"], number>>;
  /** Unread messages when the page was rendered; kept live in the browser (F7). */
  unreadMessages?: number;
  /** H6: an emergency alert the member was told about is open (Notices shows, its number in red). */
  alertOpen?: boolean;
}) {
  const t = useTranslations("Dashboard");
  const tCommon = useTranslations("Common");
  const tNav = useTranslations("Nav");
  const locale = useLocale();
  const pathname = usePathname();
  const listRef = useRef<HTMLUListElement>(null);
  const unread = useUnreadCount(unreadMessages);

  // On phones the menu is one row that scrolls sideways. Bring the current
  // page's item into view, so "My ads" is not hidden off the right edge.
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !active || list.scrollWidth <= list.clientWidth) return;
    const listBox = list.getBoundingClientRect();
    const itemBox = active.getBoundingClientRect();
    list.scrollLeft += itemBox.left - listBox.left - (listBox.width - itemBox.width) / 2;
  }, [pathname]);

  return (
    <nav aria-label={tNav("dashboard")} className="flex flex-col gap-3">
      <p className="hidden px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase lg:block">
        {mode === "host" ? tNav("modeHost") : tNav("modeSeek")}
      </p>
      <ul
        ref={listRef}
        className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0"
      >
        {menuFor(mode, showMyHome, isAdmin, alertOpen).map(({ key, icon: Icon, href }) => {
          const active = isActive(key, href, pathname, mode);
          const badge = key === "messages" ? unread : (badges[key] ?? 0);
          const content = (
            <>
              <Icon className="size-4 shrink-0" aria-hidden />
              <span className="whitespace-nowrap">{t(key)}</span>
              {badge > 0 && (
                <span
                  className={cn(
                    "ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    active
                      ? "bg-primary-foreground text-primary"
                      : key === "notices" && alertOpen
                        ? "bg-destructive text-white"
                        : "bg-accent text-accent-foreground",
                  )}
                  aria-label={
                    key === "messages"
                      ? t("unreadBadge", { count: badge })
                      : key === "myRequests"
                        ? t("offerBadge", { count: badge })
                        : t("newBadge", { count: badge })
                  }
                >
                  {formatNumber(badge, locale)}
                </span>
              )}
              {href === null && (
                <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                  {tCommon("soon")}
                </span>
              )}
            </>
          );
          const classes = cn(
            "flex items-center gap-2 rounded-md px-3 py-2 text-sm",
            active
              ? "bg-primary text-primary-foreground"
              : href
                ? "text-foreground hover:bg-muted"
                : "cursor-not-allowed text-muted-foreground",
          );
          return (
            <li key={key} className="shrink-0">
              {href ? (
                <Link href={href} className={classes} aria-current={active ? "page" : undefined}>
                  {content}
                </Link>
              ) : (
                <span className={classes} aria-disabled="true">
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <ModeSwitchButton mode={mode} variant="ghost" className="hidden lg:inline-flex" />
    </nav>
  );
}
