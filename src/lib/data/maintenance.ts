import "server-only";
import { cache } from "react";
import { MAINTENANCE_BUCKET } from "@/lib/maintenance";
import { createClient } from "@/lib/supabase/server";
import { maintenanceIdSchema } from "@/lib/validation/maintenance";
import { tenancyIdSchema } from "@/lib/validation/tenancy";
import type {
  MaintenanceCounts,
  MaintenanceInfoRow,
  MaintenanceRow,
  MaintenanceUpdateRow,
  ManagedMaintenanceRow,
} from "@/types/database";

// H3 loaders. The read functions decide who sees what: the tenancy's tenant
// and its landlord side (the ad's poster and the building's managers) read
// its maintenance requests; nobody else gets a row, admins included.

/** How long the links to the photos work. */
const PHOTO_LINK_SECONDS = 10 * 60;

/** One tenancy's requests, newest first (the tenancy page and My home). */
export async function getTenancyMaintenance(tenancyId: string): Promise<MaintenanceRow[]> {
  if (!tenancyIdSchema.safeParse(tenancyId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("tenancy_maintenance_requests", { p_tenancy_id: tenancyId });
  return data ?? [];
}

/** Every request on the caller's tenancies as the landlord side (the Maintenance page). */
export async function getManagedMaintenance(): Promise<ManagedMaintenanceRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("managed_maintenance_requests");
  return data ?? [];
}

const NO_COUNTS: MaintenanceCounts = { new_count: 0, open_count: 0, urgent_count: 0 };

/**
 * The landlord side's numbers: new (nobody answered), open (open or in
 * progress) and urgent among the open ones. Cached per request (the layout
 * and the dashboard both ask). Zeros on any error, so the menu never breaks
 * (for example before the H3 migration has run).
 */
export const getManagedMaintenanceCounts = cache(async (): Promise<MaintenanceCounts> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("managed_maintenance_counts");
  if (error || !data?.[0]) return NO_COUNTS;
  return data[0];
});

export type MaintenanceDetails = {
  info: MaintenanceInfoRow;
  updates: MaintenanceUpdateRow[];
  /** Short-lived signed links to the photos, in their order (null where signing failed). */
  photoUrls: (string | null)[];
};

/** One request's page; null when the caller is neither side of its tenancy. */
export async function getMaintenanceDetails(id: string): Promise<MaintenanceDetails | null> {
  if (!maintenanceIdSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const [{ data: rows }, { data: updates }] = await Promise.all([
    supabase.rpc("maintenance_info", { p_id: id }),
    supabase.rpc("maintenance_request_updates", { p_id: id }),
  ]);
  const info = rows?.[0];
  if (!info) return null;

  let photoUrls: (string | null)[] = [];
  if (info.photo_paths.length) {
    const { data } = await supabase.storage
      .from(MAINTENANCE_BUCKET)
      .createSignedUrls(info.photo_paths, PHOTO_LINK_SECONDS);
    photoUrls = info.photo_paths.map((path) => data?.find((d) => d.path === path)?.signedUrl ?? null);
  }
  return { info, updates: updates ?? [], photoUrls };
}

/** When the newest unread notification about one request was written, or null. */
export async function getMaintenanceNewestUnread(id: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("created_at")
    .in("type", ["maintenance_new", "maintenance_updated"])
    .eq("data->>maintenance_id", id)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.created_at ?? null;
}
