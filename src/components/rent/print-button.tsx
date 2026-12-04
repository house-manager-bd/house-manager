"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

/** Opens the browser's print dialog (print or save as PDF) for the receipt (H2). */
export function PrintButton() {
  const t = useTranslations("Receipt");
  return (
    <Button type="button" onClick={() => window.print()} data-testid="receipt-print">
      <Printer aria-hidden />
      {t("print")}
    </Button>
  );
}
