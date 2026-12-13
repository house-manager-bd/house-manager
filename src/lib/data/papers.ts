import "server-only";
import { decryptNid, decryptOwnNid, nidKeyReady } from "@/lib/crypto/nid";
import { createClient } from "@/lib/supabase/server";
import { TENANT_DOCS_BUCKET } from "@/lib/validation/offer";
import { tenancyIdSchema } from "@/lib/validation/tenancy";
import type { TenancyInfoRow, TenancyPapersRow } from "@/types/database";

// H5 loaders: the DMP form and the rental agreement of one tenancy, for its
// tenant and its landlord side only (tenancy_papers() decides). NID numbers
// arrive encrypted; they are decrypted here only when the member asked to
// see them (F8: the full number only on Show).

/** How long the link to the tenant's photo works (as on the request page, F8). */
const PHOTO_LINK_SECONDS = 10 * 60;

/** Both papers of a tenancy; null for anybody but its two sides. */
export async function getTenancyPapers(tenancyId: string): Promise<TenancyPapersRow | null> {
  if (!tenancyIdSchema.safeParse(tenancyId).success) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("tenancy_papers", { p_tenancy_id: tenancyId });
  return data?.[0] ?? null;
}

/** "•••• 3456" style: only the last 4 digits, as everywhere since F8. */
export type NidShown = { full: string | null; last4: string | null };

/**
 * The two NID numbers on the papers. With show false (the default) only the
 * last 4 digits; with show true the full numbers, decrypted on the server.
 * A number that cannot be read (no key, another key) falls back to its
 * last 4 digits.
 */
export function papersNids(
  info: Pick<TenancyInfoRow, "request_id" | "tenant_id" | "landlord_id">,
  row: TenancyPapersRow,
  show: boolean,
): { tenant: NidShown; firstParty: NidShown } {
  const ready = show && nidKeyReady();
  return {
    tenant: {
      last4: row.tenant_nid_last4,
      full:
        ready && row.tenant_nid_encrypted ? decryptNid(row.tenant_nid_encrypted, info.request_id, info.tenant_id) : null,
    },
    firstParty: {
      last4: row.first_party_nid_last4,
      full:
        ready && row.first_party_nid_encrypted ? decryptOwnNid(row.first_party_nid_encrypted, info.landlord_id) : null,
    },
  };
}

/** A short-lived signed link to the tenant's photo (F8), for the form's photo box. */
export async function getTenantPhotoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from(TENANT_DOCS_BUCKET).createSignedUrl(path, PHOTO_LINK_SECONDS);
  return data?.signedUrl ?? null;
}

/** When the newest unread tenancy_papers notification of the tenancy arrived, for marking it read. */
export async function getPapersNewestUnread(tenancyId: string): Promise<string | null> {
  if (!tenancyIdSchema.safeParse(tenancyId).success) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("created_at")
    .eq("type", "tenancy_papers")
    .eq("data->>tenancy_id", tenancyId)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.created_at ?? null;
}
