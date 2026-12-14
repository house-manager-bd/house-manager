"use client";

import { ShieldCheck, Undo2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { setAlertSafe } from "@/lib/actions/board";
import type { ErrorKey } from "@/lib/actions/result";
import { formatTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/auth/form-alert";

/**
 * H6: "I am safe" on an open alert, for everyone on its list. Shows the time
 * once marked, with Undo. Tells nobody; the list shows it.
 */
export function AlertSafeButton({ alertId, safeAt }: { alertId: string; safeAt: string | null }) {
  const t = useTranslations("Alert");
  const locale = useLocale();
  const router = useRouter();
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function save(safe: boolean) {
    setError(null);
    startTransition(async () => {
      const result = await setAlertSafe(alertId, safe);
      if (!result.ok) {
        setError(result.error);
        if (result.error === "alertClosed") router.refresh();
        return;
      }
      router.refresh();
    });
  }

  return (
    <section
      aria-labelledby="alert-safe"
      className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-primary/5 p-5"
      data-testid="alert-safe"
    >
      <h2 id="alert-safe" className="flex items-center gap-2 font-semibold">
        <ShieldCheck className="size-5 text-primary" aria-hidden />
        {t("safeTitle")}
      </h2>
      {safeAt ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-medium text-primary" data-testid="alert-safe-done">
            {t("safeDone", { time: formatTime(safeAt, locale) })}
          </p>
          <Button variant="ghost" size="sm" onClick={() => save(false)} disabled={pending} data-testid="alert-safe-undo">
            <Undo2 aria-hidden />
            {t("safeUndo")}
          </Button>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("safeBody")}</p>
          <Button size="lg" className="w-fit" onClick={() => save(true)} disabled={pending} data-testid="alert-safe-button">
            <ShieldCheck aria-hidden />
            {pending ? t("saving") : t("safeButton")}
          </Button>
        </>
      )}
      <FormError error={error} />
    </section>
  );
}
