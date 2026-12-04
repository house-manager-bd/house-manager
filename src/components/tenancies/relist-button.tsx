"use client";

import { CopyPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { relistListing } from "@/lib/actions/listing";
import type { ErrorKey } from "@/lib/actions/result";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/auth/form-alert";

/**
 * F10's Re-list on an ended tenancy's page (H1): the ad becomes a new draft
 * for the same unit with its details and photos, and the wizard opens on it.
 */
export function RelistButton({ listingId }: { listingId: string }) {
  const t = useTranslations("Ads");
  const router = useRouter();
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function relist() {
    if (!window.confirm(t("relistConfirm"))) return;
    setError(null);
    startTransition(async () => {
      const result = await relistListing(listingId);
      if (!result.ok) {
        setError(result.error);
        router.refresh();
        return;
      }
      router.push(`/post/${result.data.id}?step=3&relisted=${result.data.photosCopied}`);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Button className="w-fit" onClick={relist} disabled={pending}>
        <CopyPlus aria-hidden />
        {t("relist")}
      </Button>
      <FormError error={error} />
    </div>
  );
}
