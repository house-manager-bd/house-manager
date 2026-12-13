import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { alertIdSchema, buildingIdSchema, noticeIdSchema } from "@/lib/validation/board";
import type {
  AlertInfoRow,
  AlertListRow,
  AlertMemberRow,
  BoardBuildingRow,
  NoticeFormTenancyRow,
  NoticeInfoRow,
  NoticeListRow,
  NoticeReaderRow,
  OpenAlertRow,
} from "@/types/database";

// H6 loaders. The read functions decide who sees what: a building's landlord
// side and its active tenants see its board; a notice is read by the
// landlord side and the tenants it reached; an alert by everyone it was sent
// to. Nobody else gets a row, admins included.

/** The caller's buildings for the notice board (landlord side first). */
export async function getBoardBuildings(): Promise<BoardBuildingRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_board_buildings");
  return data ?? [];
}

/**
 * The menu's numbers: unread notices and open alerts. Cached per request.
 * Zeros on any error, so the menu never breaks (for example before the H6
 * migration has run).
 */
export const getBoardCounts = cache(async (): Promise<{ unread_notices: number; open_alerts: number }> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_board_counts");
  if (error || !data?.[0]) return { unread_notices: 0, open_alerts: 0 };
  return data[0];
});

/** Open alerts for the red banner on every dashboard page; empty on any error. */
export const getOpenAlerts = cache(async (): Promise<OpenAlertRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_open_alerts");
  if (error) return [];
  return data ?? [];
});

export async function getBuildingNotices(buildingId: string): Promise<NoticeListRow[]> {
  if (!buildingIdSchema.safeParse(buildingId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("building_notice_list", { p_building_id: buildingId });
  return data ?? [];
}

export async function getBuildingAlerts(buildingId: string): Promise<AlertListRow[]> {
  if (!buildingIdSchema.safeParse(buildingId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("building_alert_list", { p_building_id: buildingId });
  return data ?? [];
}

/** One notice for its page; null when the caller may not read it. */
export async function getNotice(noticeId: string): Promise<NoticeInfoRow | null> {
  if (!noticeIdSchema.safeParse(noticeId).success) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("notice_info", { p_notice_id: noticeId });
  return data?.[0] ?? null;
}

/** Who a notice reached (the landlord side only; empty for others). */
export async function getNoticeReaders(noticeId: string): Promise<NoticeReaderRow[]> {
  if (!noticeIdSchema.safeParse(noticeId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("notice_readers", { p_notice_id: noticeId });
  return data ?? [];
}

/** The active tenancies the notice form offers (the landlord side only). */
export async function getNoticeFormTenancies(buildingId: string): Promise<NoticeFormTenancyRow[]> {
  if (!buildingIdSchema.safeParse(buildingId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("notice_form_tenancies", { p_building_id: buildingId });
  return data ?? [];
}

export type AlertDetails = { info: AlertInfoRow; members: AlertMemberRow[] };

/** One alert's page; null when the caller may not read it. */
export async function getAlert(alertId: string): Promise<AlertDetails | null> {
  if (!alertIdSchema.safeParse(alertId).success) return null;
  const supabase = await createClient();
  const [{ data: rows }, { data: members }] = await Promise.all([
    supabase.rpc("alert_info", { p_alert_id: alertId }),
    supabase.rpc("alert_members", { p_alert_id: alertId }),
  ]);
  const info = rows?.[0];
  if (!info) return null;
  return { info, members: members ?? [] };
}

/** When the newest unread notification about one notice or alert was written, or null. */
export async function getBoardNewestUnread(kind: "notice" | "alert", id: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("created_at")
    .eq("type", kind === "notice" ? "building_notice" : "building_alert")
    .eq(kind === "notice" ? "data->>notice_id" : "data->>alert_id", id)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.created_at ?? null;
}
