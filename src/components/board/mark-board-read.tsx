"use client";

import { useEffect } from "react";
import { markAlertNotificationsRead, markNoticeRead } from "@/lib/actions/board";
import { NOTIFICATIONS_READ_EVENT } from "@/lib/realtime-events";

/**
 * Opening a notice's or an alert's page reads its news (H6): a notice is
 * marked read for the landlord side to see, and the notifications about it
 * are marked read, so the bell updates at once. The page renders this only
 * when something is unread; `newest` makes it run again when another
 * notification arrives while the page is open. Renders nothing.
 */
export function MarkBoardRead({ kind, id, newest }: { kind: "notice" | "alert"; id: string; newest: string }) {
  useEffect(() => {
    let cancelled = false;
    const mark = kind === "notice" ? markNoticeRead : markAlertNotificationsRead;
    void mark(id).then((result) => {
      if (!cancelled && result.ok) window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
    });
    return () => {
      cancelled = true;
    };
  }, [kind, id, newest]);

  return null;
}
