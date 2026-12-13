"use client";

import { Info, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** How long to wait for the print window before showing the other ways to print. */
const PRINT_WAIT_MS = 1200;

/**
 * Opens the browser's print window (print or save as PDF) for the receipt
 * (H2). Chrome on an iPhone or iPad ignores window.print(), so nothing
 * happens there (H3 fix): when no print window opens within about a second
 * (no beforeprint event and no switch to print media), a note under the
 * button explains how to print from Chrome's Share menu or from Safari.
 * Browsers that print normally never show it. H5's print pages (the DMP
 * form and the agreement) reuse it with their own test id.
 */
export function PrintButton({ testId = "receipt-print" }: { testId?: string }) {
  const t = useTranslations("Receipt");
  const [fallback, setFallback] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    const opened = () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
      setFallback(false);
    };
    const media = typeof window.matchMedia === "function" ? window.matchMedia("print") : null;
    const onMedia = (event: MediaQueryListEvent) => {
      if (event.matches) opened();
    };
    window.addEventListener("beforeprint", opened);
    media?.addEventListener?.("change", onMedia);
    return () => {
      window.removeEventListener("beforeprint", opened);
      media?.removeEventListener?.("change", onMedia);
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  function print() {
    setFallback(false);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setFallback(true);
    }, PRINT_WAIT_MS);
    try {
      window.print();
    } catch {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
      setFallback(true);
    }
  }

  return (
    <>
      <Button type="button" onClick={print} data-testid={testId}>
        <Printer aria-hidden />
        {t("print")}
      </Button>
      {/* After the other buttons in the row (order-last), on its own line once shown. */}
      <div role="status" aria-live="polite" className={cn("order-last print:hidden", fallback && "basis-full")}>
        {fallback && (
          <p
            className="flex items-start gap-2 rounded-lg border border-accent/50 bg-accent/10 p-3 text-sm"
            data-testid="receipt-print-fallback"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium">{t("printFallbackTitle")}</span>
              <span>{t("printFallbackBody")}</span>
            </span>
          </p>
        )}
      </div>
    </>
  );
}
