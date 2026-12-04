"use server";

import { revalidatePath } from "next/cache";
import { sendNotificationEmailsLater } from "@/lib/email/deliver";
import { createClient } from "@/lib/supabase/server";
import { endTenancySchema, type EndTenancyInput } from "@/lib/validation/tenancy";
import { dbErrorKey, fromZodError, type ActionResult } from "./result";

// H1 tenancy pages. The action checks the input with the shared schema; the
// database function checks the caller, the status and the dates again.

/**
 * The landlord side ends a tenancy (the tenant moved out, or never moved
 * in). The unit becomes vacant when nobody rents it through the site any
 * more, and the tenant is told, in the app and by email.
 */
export async function endTenancy(input: EndTenancyInput): Promise<ActionResult> {
  const parsed = endTenancySchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("end_tenancy", {
    p_tenancy_id: v.tenancyId,
    p_ended_on: v.endedOn,
    p_reason: v.reason,
    p_note: v.note ?? null,
  });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true };
}
