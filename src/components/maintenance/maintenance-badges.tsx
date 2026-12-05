import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { MaintenancePriority, MaintenanceStatus } from "@/types/database";
import { Badge } from "@/components/ui/badge";

/**
 * A maintenance request's status (H3): amber while it waits for an answer,
 * grey-blue in progress, teal when done, red when declined, grey when
 * withdrawn.
 */
export function MaintenanceStatusBadge({ status }: { status: MaintenanceStatus }) {
  const tEnum = useTranslations("Enums");
  const label = tEnum(`maintenanceStatus.${status}`);
  if (status === "open") return <Badge variant="warning">{label}</Badge>;
  if (status === "in_progress") return <Badge variant="default">{label}</Badge>;
  if (status === "done") return <Badge variant="success">{label}</Badge>;
  if (status === "declined") return <Badge className="bg-destructive/10 text-destructive">{label}</Badge>;
  return <Badge variant="muted">{label}</Badge>;
}

/** Only urgent requests get a badge; normal ones need none. */
export function MaintenancePriorityBadge({ priority }: { priority: MaintenancePriority }) {
  const tEnum = useTranslations("Enums");
  if (priority !== "urgent") return null;
  return (
    <Badge className="border-destructive/40 bg-destructive/10 text-destructive" data-testid="maintenance-urgent">
      <TriangleAlert className="size-3" aria-hidden />
      {tEnum("maintenancePriority.urgent")}
    </Badge>
  );
}
