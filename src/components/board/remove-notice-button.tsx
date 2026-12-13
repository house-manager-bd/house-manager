"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { removeNotice } from "@/lib/actions/board";
import type { ErrorKey } from "@/lib/actions/result";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/auth/form-alert";

/** H6: the landlord side takes a notice down (not a rent change). Tells nobody. */
export function RemoveNoticeButton({ noticeId }: { noticeId: string }) {
  const t = useTranslations("Board");
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(null);
    if (!window.confirm(t("removeConfirm"))) return;
    startTransition(async () => {
      const result = await removeNotice(noticeId);
      if (!result.ok) {
        setError(result.error);
        if (result.error === "noticeChanged") router.refresh();
        return;
      }
      router.replace(`/dashboard/notices/${noticeId}?done=removed`, { scroll: false });
    });
  }

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <h2 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
        <Trash2 className="size-5 text-muted-foreground" aria-hidden />
        {t("removeTitle")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("removeBody")}</p>
      <FormError error={error} />
      <Button
        variant="outline"
        className="w-fit border-destructive/40 text-destructive hover:text-destructive"
        onClick={remove}
        disabled={pending}
        data-testid="notice-remove"
      >
        <Trash2 aria-hidden />
        {pending ? t("removing") : t("removeOpen")}
      </Button>
    </section>
  );
}
