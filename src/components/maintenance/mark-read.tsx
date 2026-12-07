"use client";

import { useEffect } from "react";
import { markMaintenanceNotificationsRead } from "@/lib/actions/maintenance";
import { NOTIFICATIONS_READ_EVENT } from "@/lib/realtime-events";

/**
 * Opening a maintenance request's page reads its news, so its notifications
 * are marked read (H3), and the bell updates at once. The page renders this
 * only when such notifications are unread; `newest` makes it run again when
 * another arrives while the page is open. Renders nothing.
 */
export function MarkMaintenanceNotificationsRead({ id, newest }: { id: string; newest: string }) {
  useEffect(() => {
    let cancelled = false;
    void markMaintenanceNotificationsRead(id).then((result) => {
      if (!cancelled && result.ok) window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
    });
    return () => {
      cancelled = true;
    };
  }, [id, newest]);

  return null;
}
