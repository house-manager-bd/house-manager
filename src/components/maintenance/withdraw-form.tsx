"use client";

import { Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { withdrawMaintenanceRequest } from "@/lib/actions/maintenance";
import type { ErrorKey } from "@/lib/actions/result";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/auth/form-alert";

/**
 * The tenant withdraws a maintenance request nobody has answered yet (H3),
 * for example when the problem went away. Tells nobody.
 */
export function WithdrawMaintenanceForm({ id: requestId }: { id: string }) {
  const t = useTranslations("Maintenance");
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function withdraw() {
    setError(null);
    if (!window.confirm(t("withdrawConfirm"))) return;
    startTransition(async () => {
      const result = await withdrawMaintenanceRequest(requestId);
      if (!result.ok) {
        setError(result.error);
        if (result.error === "maintenanceChanged") router.refresh();
        return;
      }
      router.replace(`/dashboard/maintenance/${requestId}?done=withdrawn`, { scroll: false });
    });
  }

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <h2 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
        <Undo2 className="size-5 text-muted-foreground" aria-hidden />
        {t("withdrawTitle")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("withdrawBody")}</p>
      <FormError error={error} />
      <Button
        variant="outline"
        className="w-fit border-destructive/40 text-destructive hover:text-destructive"
        onClick={withdraw}
        disabled={pending}
        data-testid="maintenance-withdraw"
      >
        <Undo2 aria-hidden />
        {pending ? t("withdrawing") : t("withdrawOpen")}
      </Button>
    </section>
  );
}
