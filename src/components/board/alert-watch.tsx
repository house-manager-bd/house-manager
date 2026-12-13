"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";

/**
 * H6: keeps the red banner in step while a dashboard page is open. When the
 * member's notifications change (Realtime) or the window gets focus, it asks
 * which alerts are open now, and reloads the page's server parts only when
 * that differs from what the page shows (`openIds`). Renders nothing.
 */
export function AlertWatch({ userId, openIds }: { userId: string; openIds: string }) {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    let stop = () => {};
    // Loaded after the page has shown, like the header bell (F12).
    const modules = Promise.all([import("@/lib/supabase/client"), import("@/lib/realtime")]);

    const check = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const [{ createClient }] = await modules;
        const { data, error } = await createClient().rpc("my_open_alerts");
        if (cancelled || error || !data) return;
        const now = data
          .map((a) => `${a.id}:${a.my_safe_at ? 1 : 0}`)
          .sort()
          .join(",");
        if (now !== openIds) router.refresh();
      }, 500);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };

    modules.then(([, { watchNotifications }]) => {
      if (!cancelled) stop = watchNotifications({ userId, onChange: check });
    });
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stop();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, openIds, router]);

  return null;
}
