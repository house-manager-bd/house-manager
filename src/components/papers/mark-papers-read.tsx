"use client";

import { useEffect } from "react";
import { markPapersNotificationsRead } from "@/lib/actions/papers";
import { NOTIFICATIONS_READ_EVENT } from "@/lib/realtime-events";

/**
 * Opening the tenancy page or one of its papers reads the papers' news, so
 * the tenancy_papers notifications of that tenancy are marked read (H5) and
 * the bell updates at once. Rendered only when such notifications are
 * unread; `newest` makes it run again when another arrives. Renders nothing.
 */
export function MarkPapersNotificationsRead({ tenancyId, newest }: { tenancyId: string; newest: string }) {
  useEffect(() => {
    let cancelled = false;
    void markPapersNotificationsRead(tenancyId).then((result) => {
      if (!cancelled && result.ok) window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
    });
    return () => {
      cancelled = true;
    };
  }, [tenancyId, newest]);

  return null;
}
