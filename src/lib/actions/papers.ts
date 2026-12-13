"use server";

import { revalidatePath } from "next/cache";
import { encryptOwnNid, nidKeyReady } from "@/lib/crypto/nid";
import { sendNotificationEmailsLater } from "@/lib/email/deliver";
import { createClient } from "@/lib/supabase/server";
import { agreementSchema, dmpFormSchema, type AgreementInput, type DmpFormInput } from "@/lib/validation/papers";
import { tenancyIdSchema } from "@/lib/validation/tenancy";
import { dbErrorKey, fromZodError, type ActionResult } from "./result";

// H5 DMP form and rental agreement. The actions check the input with the
// shared schemas; the database functions check the caller, the tenancy and
// every value again, and tell the other side.

/** The tenant fills in (or corrects) the rest of the DMP tenant form. The landlord side is told. */
export async function saveDmpForm(input: DmpFormInput): Promise<ActionResult> {
  const parsed = dmpFormSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_dmp_form", {
    p_tenancy_id: v.tenancyId,
    p_form: {
      father_name: v.fatherName,
      birth_date: v.birthDate,
      marital_status: v.maritalStatus,
      religion: v.religion,
      education: v.education,
      occupation: v.occupation,
      workplace: v.workplace,
      email: v.email,
      emergency_name: v.emergencyName,
      emergency_relation: v.emergencyRelation,
      emergency_phone: v.emergencyPhone,
      emergency_address: v.emergencyAddress,
      members: v.members.map((m) => ({ name: m.name, age: m.age, occupation: m.occupation, phone: m.phone })),
      worker_name: v.workerName,
      worker_phone: v.workerPhone,
      worker_address: v.workerAddress,
      driver_name: v.driverName,
      driver_phone: v.driverPhone,
      driver_address: v.driverAddress,
      prev_landlord_name: v.prevLandlordName,
      prev_landlord_phone: v.prevLandlordPhone,
      prev_address: v.prevAddress,
      leave_reason: v.leaveReason,
    },
  });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true };
}

/**
 * The landlord side prepares (or changes) the rental agreement. When the
 * member is the agreement's first party, their own father's name, NID and
 * address are saved first (the NID encrypted here, never sent to the
 * database as typed). The tenant is told.
 */
export async function saveAgreement(input: AgreementInput): Promise<ActionResult> {
  const parsed = agreementSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  if (v.own) {
    const { data: auth } = await supabase.auth.getClaims();
    const uid = auth?.claims?.sub;
    if (!uid) return { ok: false, error: "loginRequired" };
    let nidEncrypted: string | null = null;
    let nidLast4: string | null = null;
    if (v.own.nid) {
      if (!nidKeyReady()) {
        console.error("H5: NID_ENCRYPTION_KEY is missing or invalid; see docs/SETUP.md section 8.7");
        return { ok: false, error: "nidNotReady" };
      }
      nidEncrypted = encryptOwnNid(v.own.nid, uid);
      nidLast4 = v.own.nid.slice(-4);
    }
    const { error } = await supabase.rpc("save_landlord_details", {
      p_father_name: v.own.fatherName,
      p_address: v.own.address,
      p_nid_encrypted: nidEncrypted,
      p_nid_last4: nidLast4,
    });
    if (error) return { ok: false, error: dbErrorKey(error) };
  }

  const { error } = await supabase.rpc("save_tenancy_agreement", {
    p_tenancy_id: v.tenancyId,
    p_terms: {
      term_months: v.termMonths,
      rent_notice_days: v.rentNoticeDays,
      end_notice_days: v.endNoticeDays,
      advance_return_days: v.advanceReturnDays,
      electricity_by: v.electricityBy,
      electricity_meter: v.electricityMeter,
      gas_by: v.gasBy,
      water_by: v.waterBy,
      service_by: v.serviceBy,
      service_amount: v.serviceAmount,
      furnishings: v.furnishings,
      extra_terms: v.extraTerms,
    },
  });
  if (error) return { ok: false, error: dbErrorKey(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  sendNotificationEmailsLater();
  return { ok: true };
}

/**
 * Marks the caller's tenancy_papers notifications of one tenancy as read,
 * when the tenancy page or a paper's page is opened. No revalidation: the
 * bell updates itself (Realtime and the read event).
 */
export async function markPapersNotificationsRead(tenancyId: string): Promise<ActionResult> {
  const parsed = tenancyIdSchema.safeParse(tenancyId);
  if (!parsed.success) return { ok: false, error: "generic" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_papers_notifications_read", { p_tenancy_id: parsed.data });
  if (error) return { ok: false, error: dbErrorKey(error) };
  return { ok: true };
}
