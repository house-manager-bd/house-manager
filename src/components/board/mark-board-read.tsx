"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { markAlertNotificationsRead, markNoticeRead } from "@/lib/actions/board";
import { NOTIFICATIONS_READ_EVENT } from "@/lib/realtime-events";

/**
 * Opening a notice's or an alert's page reads its news (H6): a notice is
 * marked read for the landlord side to see, and the notifications about it
 * are marked read, so the bell updates at once. The page renders this only
 * when something is unread; `newest` makes it run again when another
 * notification arrives while the page is open. `refresh` (a tenant's own
 * unread copy) reloads the server parts afterwards, because the menu's
 * Notices number counts unread copies and the layout does not re-render on
 * its own. Renders nothing.
 */
export function MarkBoardRead({
  kind,
  id,
  newest,
  refresh = false,
}: {
  kind: "notice" | "alert";
  id: string;
  newest: string;
  refresh?: boolean;
}) {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    const mark = kind === "notice" ? markNoticeRead : markAlertNotificationsRead;
    void mark(id).then((result) => {
      if (cancelled || !result.ok) return;
      window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
      if (refresh) router.refresh();
    });
    return () => {
      cancelled = true;
    };
  }, [kind, id, newest, refresh, router]);

  return null;
}
