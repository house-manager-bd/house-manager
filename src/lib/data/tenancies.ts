import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { tenancyIdSchema } from "@/lib/validation/tenancy";
import type { ManagedTenancyRow, MyTenancyRow, TenancyInfoRow } from "@/types/database";

// H1 loaders. The read functions decide who sees what: the tenant reads
// their own tenancies, the landlord side (the ad's poster and the building's
// managers) the tenancies of the ads it manages.

/** Every tenancy of the caller's ads, active and ended, by building and unit (the Tenants page). */
export async function getManagedTenancies(): Promise<ManagedTenancyRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("managed_tenancies");
  return data ?? [];
}

/** The caller's own tenancies, active first (My home). */
export async function getMyTenancies(): Promise<MyTenancyRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_tenancies");
  return data ?? [];
}

/** One tenancy's page; null when the caller is neither its tenant nor its landlord side. */
export async function getTenancyInfo(tenancyId: string): Promise<TenancyInfoRow | null> {
  if (!tenancyIdSchema.safeParse(tenancyId).success) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("tenancy_info", { p_tenancy_id: tenancyId });
  return data?.[0] ?? null;
}

/**
 * How many active tenancies the member holds as a tenant, for the "My home"
 * menu item. Cached per request (the layout and the dashboard both ask).
 */
export const getMyActiveTenancyCount = cache(async (userId: string): Promise<number> => {
  const supabase = await createClient();
  const { count } = await supabase
    .from("tenancies")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", userId)
    .eq("status", "active");
  return count ?? 0;
});

/**
 * How many tenancies, active or ended, the member holds as a tenant. Since H2
 * "My home" stays in the menu after a tenancy ends, so a former tenant can
 * still reach the ended tenancy and its rent receipts (Section 13).
 */
export const getMyTenancyCount = cache(async (userId: string): Promise<number> => {
  const supabase = await createClient();
  const { count } = await supabase
    .from("tenancies")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", userId);
  return count ?? 0;
});

