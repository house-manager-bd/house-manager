import type { ZodError } from "zod";
import type messages from "../../../messages/en.json";

export type ErrorKey = keyof (typeof messages)["Errors"];

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: ErrorKey; fieldErrors?: Record<string, ErrorKey> };

export function fromZodError(error: ZodError): {
  ok: false;
  error: ErrorKey;
  fieldErrors: Record<string, ErrorKey>;
} {
  const fieldErrors: Record<string, ErrorKey> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message as ErrorKey;
  }
  const first = Object.values(fieldErrors)[0] ?? "generic";
  return { ok: false, error: first, fieldErrors };
}

/** Maps Supabase Auth error codes to our translated messages. */
export function authErrorKey(error: { code?: string; status?: number } | null): ErrorKey {
  switch (error?.code) {
    case "invalid_credentials":
      return "invalidCredentials";
    case "email_not_confirmed":
      return "emailNotConfirmed";
    case "user_already_exists":
    case "email_exists":
      return "userExists";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "rateLimited";
    case "same_password":
      return "samePassword";
    case "weak_password":
      return "weakPassword";
    default:
      return error?.status === 429 ? "rateLimited" : "generic";
  }
}

/** Maps Postgres and PostgREST errors from our tables and functions. */
export function dbErrorKey(error: { code?: string; message?: string } | null): ErrorKey {
  switch (error?.message) {
    case "unit_has_open_listing":
      return "unitHasOpenAd";
    case "banned":
      return "accountBanned";
    case "not_allowed":
    case "not_authenticated":
      return "notAllowed";
    case "photo_too_small":
      return "photoTooSmall";
    // F5 moderation
    case "own_listing":
      return "ownListing";
    case "already_reported":
      return "alreadyReported";
    case "report_limit":
      return "reportLimit";
    case "details_required":
      return "detailsRequired";
    case "reason_required":
      return "reasonRequired";
    case "wrong_status":
      return "wrongStatus";
    case "poster_banned":
      return "posterBanned";
    case "cannot_ban_self":
    case "cannot_ban_admin":
      return "cannotBan";
    case "not_a_draft":
      return "notADraft";
    case "listing_incomplete":
      return "listingIncomplete";
    case "too_many_photos":
      return "photoLimit";
    case "duplicate_photo":
      return "photoDuplicate";
    case "invalid_photo":
      return "uploadFailed";
    case "reveal_limit":
      return "revealLimit";
    // F6 rental requests
    case "listing_not_active":
      return "listingNotActive";
    case "profile_incomplete":
      return "profileIncomplete";
    case "move_in_invalid":
      return "moveInInvalid";
    case "too_many_members":
      return "tooManyMembers";
    case "already_requested":
      return "alreadyRequested";
    case "request_declined":
      return "requestDeclined";
    case "request_limit":
      return "requestLimit";
    case "request_daily_limit":
      return "requestDailyLimit";
    case "seeker_banned":
      return "seekerBanned";
    case "invalid_request":
      return "generic";
    // F7 message threads
    case "thread_closed":
      return "threadClosed";
    case "thread_paused":
      return "threadPaused";
    case "member_banned":
      return "memberBanned";
    case "wait_for_reply":
      return "waitForReply";
    case "message_rate_limit":
      return "messageRateLimit";
    case "invalid_message":
      return "textTooLong";
    // F8 offer and confirm
    case "offer_limit":
      return "offerLimit";
    case "not_enough_seats":
      return "notEnoughSeats";
    case "offer_rent_invalid":
      return "offerRentInvalid";
    case "offer_advance_invalid":
      return "offerAdvanceInvalid";
    case "offer_expired":
      return "offerExpired";
    case "consent_required":
      return "consentRequired";
    case "nid_invalid":
      return "nidInvalid";
    case "address_invalid":
      return "addressInvalid";
    case "photo_missing":
      return "photoMissing";
    case "unit_occupied":
      return "unitOccupied";
    case "already_tenant":
      return "alreadyTenant";
    // F10 managing ads and properties
    case "listing_paused":
      return "listingPaused";
    case "renew_too_early":
      return "renewTooEarly";
    case "renew_too_late":
      return "renewTooLate";
    case "unit_has_tenancy":
      return "unitHasTenancy";
    case "slots_below_offers":
      return "slotsBelowOffers";
    case "photo_minimum":
      return "photoMinimum";
    case "saved_limit":
      return "savedLimit";
    case "email_invalid":
      return "emailInvalid";
    case "invite_self":
      return "inviteSelf";
    case "already_manager":
      return "alreadyManager";
    case "invite_limit":
      return "inviteLimit";
    case "invite_invalid":
      return "inviteInvalid";
    case "cannot_remove_manager":
      return "cannotRemoveManager";
    case "invalid_values":
      return "generic";
    // F11 viewing slots
    case "viewing_date_invalid":
      return "viewingDateInvalid";
    case "viewing_time_invalid":
      return "viewingTimeInvalid";
    case "viewing_too_many":
      return "viewingTooMany";
    case "viewing_too_soon":
      return "viewingTooSoon";
    case "viewing_overlap":
      return "viewingOverlap";
    case "viewing_limit":
      return "viewingLimit";
    case "viewing_started":
      return "viewingStarted";
    case "viewing_taken":
      return "viewingTaken";
    case "viewing_gone":
    case "viewing_changed":
      return "viewingGone";
    case "viewing_change_limit":
      return "viewingChangeLimit";
    // H1 tenancy pages
    case "tenancy_changed":
      return "tenancyChanged";
    case "end_reason_required":
      return "choiceRequired";
    case "end_note_required":
      return "detailsRequired";
    case "end_date_invalid":
      return "endDateInvalid";
    case "invalid_note":
      return "textTooLong";
    // H2 rent ledger and receipts
    case "month_invalid":
      return "monthInvalid";
    case "month_paid":
      return "monthPaid";
    case "advance_paid":
      return "advancePaid";
    case "amount_too_high":
      return "amountTooHigh";
    case "amount_invalid":
      return "numberRange";
    case "paid_date_invalid":
      return "paidDateInvalid";
    case "payment_method_required":
      return "paymentMethodRequired";
    case "invalid_reference":
      return "textTooLong";
    case "receipt_changed":
      return "receiptChanged";
    case "void_reason_required":
      return "voidReasonRequired";
    // H3 maintenance requests
    case "maintenance_category_required":
      return "choiceRequired";
    case "maintenance_description_short":
      return "maintenanceDescriptionShort";
    case "maintenance_photo_limit":
      return "maintenancePhotoLimit";
    case "maintenance_photo_missing":
      return "maintenancePhotoMissing";
    case "maintenance_open_limit":
      return "maintenanceOpenLimit";
    case "maintenance_daily_limit":
      return "maintenanceDailyLimit";
    // H4 bills and dues
    case "charge_label_required":
      return "chargeLabelRequired";
    case "charge_limit":
      return "chargeLimit";
    case "charge_below_paid":
      return "chargeBelowPaid";
    case "charge_changed":
      return "chargeChanged";
    case "rent_change_paid":
      return "rentChangePaid";
    case "rent_unchanged":
      return "rentUnchanged";
    case "rent_invalid":
      return "numberRange";
    case "due_day_invalid":
      return "dueDayInvalid";
    case "maintenance_changed":
      return "maintenanceChanged";
    // H5 DMP form and agreement
    case "birth_date_invalid":
      return "birthDateInvalid";
    case "maintenance_note_required":
      return "maintenanceNoteRequired";
    // H6 notice board and emergency alerts
    case "notice_text_required":
      return "required";
    case "notice_time_invalid":
      return "noticeTimeInvalid";
    case "notice_no_tenants":
      return "noticeNoTenants";
    case "notice_limit":
      return "noticeLimit";
    case "notice_too_short":
      return "noticeTooShort";
    case "notice_changed":
      return "noticeChanged";
    case "alert_kind_required":
    case "choice_required":
      return "choiceRequired";
    case "alert_limit":
      return "alertLimit";
    case "alert_closed":
      return "alertClosed";
  }
  switch (error?.code) {
    case "23505":
      return "labelTaken";
    case "23503":
      return "unitHasAds";
    case "42501":
      return "notAllowed";
    default:
      return "generic";
  }
}
