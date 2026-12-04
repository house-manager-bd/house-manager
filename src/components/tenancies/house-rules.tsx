import { ScrollText } from "lucide-react";
import { useTranslations } from "next-intl";
import type { HouseRules as Rules } from "@/types/database";

/**
 * The building's house rules (set once on the building, F2) and the extra
 * rules written on the ad, for both sides of a tenancy (H1). The same lines
 * as on the building's page.
 */
export function HouseRules({ rules, extraRules }: { rules: Rules | null; extraRules: string | null }) {
  const t = useTranslations("Tenancy");
  const tForm = useTranslations("BuildingForm");
  const r = rules ?? {};
  const lines = [
    r.guests_overnight !== undefined && `${tForm("guestsOvernight")}: ${r.guests_overnight ? "✓" : "✗"}`,
    r.rooftop_use !== undefined && `${tForm("rooftopUse")}: ${r.rooftop_use ? "✓" : "✗"}`,
    r.pets !== undefined && `${tForm("pets")}: ${r.pets ? "✓" : "✗"}`,
    r.smoking !== undefined && `${tForm("smoking")}: ${r.smoking ? "✓" : "✗"}`,
    r.gate_closing_time && `${tForm("gateClosingTime")}: ${r.gate_closing_time}`,
    r.notes?.trim(),
  ].filter(Boolean) as string[];
  const extra = extraRules?.trim();

  return (
    <section aria-labelledby="house-rules" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <h2 id="house-rules" className="flex items-center gap-2 font-semibold">
        <ScrollText className="size-5 text-muted-foreground" aria-hidden />
        {t("houseRules")}
      </h2>
      {lines.length > 0 ? (
        <ul className="list-inside list-disc text-sm" data-testid="house-rules">
          {lines.map((line) => (
            <li key={line} className="break-words">
              {line}
            </li>
          ))}
        </ul>
      ) : (
        !extra && <p className="text-sm text-muted-foreground">{t("noRules")}</p>
      )}
      {extra && (
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-muted-foreground">{t("adRules")}</span>
          <p className="break-words whitespace-pre-line">{extra}</p>
        </div>
      )}
    </section>
  );
}
