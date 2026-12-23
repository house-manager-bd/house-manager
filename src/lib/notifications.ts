import type { createTranslator } from "next-intl";
import { dhakaDay, formatDate, formatDateTime, formatTaka, formatTime, formatVisitDay } from "@/lib/format";
import { formatMonth, formatReceiptNo } from "@/lib/rent";
import type { NotificationData, NotificationRow, NotificationType } from "@/types/database";
import type messages from "../../messages/en.json";

// F9 notifications: what each type says and where it leads. Shared by the
// notifications page (in the member's current language) and the emails (in
// the member's saved language), so both always say the same thing.

/** How many notifications one page of the list shows. */
export const NOTIFICATION_PAGE_SIZE = 30;

/** Where an older page starts: the last shown notification's time and id. */
export type NotificationCursor = { at: string; id: string };

const CURSOR_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The ?before= value of the list page: "<time>_<id>". */
export function cursorParam(c: NotificationCursor) {
  return `${c.at}_${c.id}`;
}

/** Reads ?before=; anything that is not a valid cursor means the first page. */
export function parseCursor(value: unknown): NotificationCursor | null {
  if (typeof value !== "string") return null;
  const i = value.lastIndexOf("_");
  if (i < 0) return null;
  const at = value.slice(0, i);
  const id = value.slice(i + 1);
  return CURSOR_AT.test(at) && UUID.test(id) ? { at, id } : null;
}

/** Every type this version of the app can describe (TypeScript keeps the list complete). */
const KNOWN_TYPES: Record<NotificationType, true> = {
  request_new: true,
  request_shortlisted: true,
  request_declined: true,
  offer_received: true,
  offer_taken_back: true,
  offer_accepted: true,
  offer_turned_down: true,
  offer_expired: true,
  ad_approved: true,
  ad_rejected: true,
  ad_hidden: true,
  ad_restored: true,
  ad_expiring: true,
  ad_expired: true,
  request_expired: true,
  caretaker_invited: true,
  caretaker_joined: true,
  caretaker_declined: true,
  caretaker_removed: true,
  caretaker_left: true,
  viewing_booked: true,
  viewing_cancelled: true,
  viewing_reminder: true,
  viewing_slots_added: true,
  tenancy_ended: true,
  rent_received: true,
  rent_receipt_voided: true,
  maintenance_new: true,
  maintenance_updated: true,
  rent_dues_changed: true,
  rent_due_reminder: true,
  tenancy_papers: true,
  building_notice: true,
  building_alert: true,
  ad_needs_review: true,
};

/**
 * Whether this version of the app knows the type. Production and previews
 * share one database, so a deployment may claim an email of a type that a
 * newer feature added; it leaves that one for a newer deployment.
 */
export function isKnownNotificationType(type: string): type is NotificationType {
  return Object.prototype.hasOwnProperty.call(KNOWN_TYPES, type);
}

/** Keys under Notifications.types in messages/*.json. offer_expired has one text per side. */
export type NotificationTextKey =
  | "requestNew"
  | "requestShortlisted"
  | "requestDeclined"
  | "offerReceived"
  | "offerTakenBack"
  | "offerAccepted"
  | "offerTurnedDown"
  | "offerExpiredSeeker"
  | "offerExpiredLandlord"
  | "adApproved"
  | "adRejected"
  | "adHidden"
  | "adRestored"
  | "adExpiring"
  | "adExpired"
  | "requestExpiredSeeker"
  | "requestExpiredLandlord"
  | "caretakerInvited"
  | "caretakerJoined"
  | "caretakerDeclined"
  | "caretakerRemoved"
  | "caretakerLeft"
  | "viewingBooked"
  | "viewingMoved"
  | "viewingCancelledByMember"
  | "viewingCancelledByLandlord"
  | "viewingReminderSeeker"
  | "viewingReminderLandlord"
  | "viewingSlotsAdded"
  | "tenancyEnded"
  | "rentReceived"
  | "rentReceiptVoided"
  | "maintenanceNew"
  | "maintenanceNewUrgent"
  | "maintenanceStarted"
  | "maintenanceProgress"
  | "maintenanceDone"
  | "maintenanceDeclined"
  | "duesBillsAdded"
  | "duesBillRemoved"
  | "duesRentChanged"
  | "duesDueDay"
  | "rentDueReminder"
  | "papersDmpFilled"
  | "papersDmpChanged"
  | "papersAgreementReady"
  | "papersAgreementChanged"
  | "noticeGeneral"
  | "noticeWaterOff"
  | "noticePowerOff"
  | "noticeGasOff"
  | "noticeRentChange"
  | "alertRaised"
  | "alertRaisedUnit"
  | "alertAllClear"
  | "alertFalseAlarm"
  | "adNeedsReview";

type OneTextType = Exclude<
  NotificationType,
  | "offer_expired"
  | "request_expired"
  | "viewing_booked"
  | "viewing_cancelled"
  | "viewing_reminder"
  | "maintenance_new"
  | "maintenance_updated"
  | "rent_dues_changed"
  | "tenancy_papers"
  | "building_notice"
  | "building_alert"
>;

const TEXT_KEYS: Record<OneTextType, NotificationTextKey> = {
  request_new: "requestNew",
  request_shortlisted: "requestShortlisted",
  request_declined: "requestDeclined",
  offer_received: "offerReceived",
  offer_taken_back: "offerTakenBack",
  offer_accepted: "offerAccepted",
  offer_turned_down: "offerTurnedDown",
  ad_approved: "adApproved",
  ad_rejected: "adRejected",
  ad_hidden: "adHidden",
  ad_restored: "adRestored",
  ad_expiring: "adExpiring",
  ad_expired: "adExpired",
  caretaker_invited: "caretakerInvited",
  caretaker_joined: "caretakerJoined",
  caretaker_declined: "caretakerDeclined",
  caretaker_removed: "caretakerRemoved",
  caretaker_left: "caretakerLeft",
  viewing_slots_added: "viewingSlotsAdded",
  tenancy_ended: "tenancyEnded",
  rent_received: "rentReceived",
  rent_receipt_voided: "rentReceiptVoided",
  rent_due_reminder: "rentDueReminder",
  ad_needs_review: "adNeedsReview",
};

export function notificationTextKey(type: NotificationType, data: NotificationData): NotificationTextKey {
  if (type === "offer_expired") return data.side === "landlord" ? "offerExpiredLandlord" : "offerExpiredSeeker";
  if (type === "request_expired") return data.side === "landlord" ? "requestExpiredLandlord" : "requestExpiredSeeker";
  // F11: one text per case.
  if (type === "viewing_booked") return data.changed ? "viewingMoved" : "viewingBooked";
  if (type === "viewing_cancelled") return data.by === "landlord" ? "viewingCancelledByLandlord" : "viewingCancelledByMember";
  if (type === "viewing_reminder") return data.side === "landlord" ? "viewingReminderLandlord" : "viewingReminderSeeker";
  // H3: urgent reports stand out; each answer has its own text.
  if (type === "maintenance_new") return data.priority === "urgent" ? "maintenanceNewUrgent" : "maintenanceNew";
  if (type === "maintenance_updated") {
    if (data.status === "done") return "maintenanceDone";
    if (data.status === "declined") return "maintenanceDeclined";
    return data.changed === false ? "maintenanceProgress" : "maintenanceStarted";
  }
  // H4: one text per change.
  if (type === "rent_dues_changed") {
    if (data.change === "bill_removed") return "duesBillRemoved";
    if (data.change === "rent_changed") return "duesRentChanged";
    if (data.change === "due_day") return "duesDueDay";
    return "duesBillsAdded";
  }
  // H5: which paper, and whether it was there before.
  if (type === "tenancy_papers") {
    if (data.paper === "dmp_form") return data.changed ? "papersDmpChanged" : "papersDmpFilled";
    return data.changed ? "papersAgreementChanged" : "papersAgreementReady";
  }
  // H6: one text per kind of notice; an alert when sent (with the sender's unit when a tenant) and when closed.
  if (type === "building_notice") {
    if (data.notice_kind === "water_off") return "noticeWaterOff";
    if (data.notice_kind === "power_off") return "noticePowerOff";
    if (data.notice_kind === "gas_off") return "noticeGasOff";
    if (data.notice_kind === "rent_change") return "noticeRentChange";
    return "noticeGeneral";
  }
  if (type === "building_alert") {
    if (data.state === "closed") return data.close_kind === "false_alarm" ? "alertFalseAlarm" : "alertAllClear";
    return data.unit_label ? "alertRaisedUnit" : "alertRaised";
  }
  return TEXT_KEYS[type];
}

/**
 * request: the request's page; ad: the public ad page; myAds: the poster's
 * ads (with the reason, or the Renew button); properties: My properties or
 * one building's page (F10 caretakers); tenancy: the tenancy's page (H1);
 * receipt: a rent receipt's page (H2); maintenance: a maintenance request's
 * page (H3); notice and alert: a building notice's or an emergency alert's
 * page (H6); review: the admins' review queue.
 */
export type NotificationTargetKind =
  | "request"
  | "ad"
  | "myAds"
  | "properties"
  | "tenancy"
  | "receipt"
  | "maintenance"
  | "notice"
  | "alert"
  | "review";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where opening a notification leads (a path without the language prefix). */
export function notificationTarget(
  n: Pick<NotificationRow, "type" | "request_id" | "listing_id"> & { data?: NotificationData | null },
): { href: string; kind: NotificationTargetKind } {
  // H2: the receipt's page, before its request's page.
  if (
    (n.type === "rent_received" || n.type === "rent_receipt_voided") &&
    n.data?.receipt_id &&
    UUID_RE.test(n.data.receipt_id)
  ) {
    return { href: `/dashboard/receipts/${n.data.receipt_id}`, kind: "receipt" };
  }
  // H3: the maintenance request's page, before its request's page.
  if (
    (n.type === "maintenance_new" || n.type === "maintenance_updated") &&
    n.data?.maintenance_id &&
    UUID_RE.test(n.data.maintenance_id)
  ) {
    return { href: `/dashboard/maintenance/${n.data.maintenance_id}`, kind: "maintenance" };
  }
  // H1: the tenancy's page, before its request's page.
  if (n.type === "tenancy_ended" && n.data?.tenancy_id && UUID_RE.test(n.data.tenancy_id)) {
    return { href: `/dashboard/tenancies/${n.data.tenancy_id}`, kind: "tenancy" };
  }
  // H4: the tenancy's rent ledger, or its bills.
  if (
    (n.type === "rent_dues_changed" || n.type === "rent_due_reminder") &&
    n.data?.tenancy_id &&
    UUID_RE.test(n.data.tenancy_id)
  ) {
    const anchor = n.type === "rent_dues_changed" ? "#bills" : "#rent";
    return { href: `/dashboard/tenancies/${n.data.tenancy_id}${anchor}`, kind: "tenancy" };
  }
  // H6: the notice's or the alert's own page.
  if (n.type === "building_notice" && n.data?.notice_id && UUID_RE.test(n.data.notice_id)) {
    return { href: `/dashboard/notices/${n.data.notice_id}`, kind: "notice" };
  }
  if (n.type === "building_alert" && n.data?.alert_id && UUID_RE.test(n.data.alert_id)) {
    return { href: `/dashboard/alerts/${n.data.alert_id}`, kind: "alert" };
  }
  if (n.type === "building_notice" || n.type === "building_alert") {
    return { href: "/dashboard/notices", kind: "notice" };
  }
  // H5: the papers on the tenancy's page.
  if (n.type === "tenancy_papers" && n.data?.tenancy_id && UUID_RE.test(n.data.tenancy_id)) {
    return { href: `/dashboard/tenancies/${n.data.tenancy_id}#papers`, kind: "tenancy" };
  }
  if (n.request_id) return { href: `/dashboard/requests/${n.request_id}`, kind: "request" };
  if ((n.type === "ad_approved" || n.type === "ad_restored") && n.listing_id) {
    return { href: `/ads/${n.listing_id}`, kind: "ad" };
  }
  // For admins only: the queue itself, where the ad waits.
  if (n.type === "ad_needs_review") return { href: "/admin/queue", kind: "review" };
  if (n.type.startsWith("caretaker_")) {
    const building = n.data?.building_id;
    // The invited member and a removed caretaker cannot open the building's page.
    if (building && UUID_RE.test(building) && n.type !== "caretaker_invited" && n.type !== "caretaker_removed") {
      return { href: `/dashboard/properties/${building}`, kind: "properties" };
    }
    return { href: "/dashboard/properties", kind: "properties" };
  }
  return { href: "/dashboard/ads", kind: "myAds" };
}

/**
 * The values the type's body text needs. The decline reason and household
 * labels come translated from the Enums namespace, so the whole sentence is
 * in one language.
 */
export function notificationValues(
  data: NotificationData,
  locale: string,
  labels: {
    reason?: string;
    household?: string;
    member: string;
    endReason?: string;
    category?: string;
    dueRule?: string;
    alertKind?: string;
  },
): Record<string, string | number> {
  return {
    name: data.member_name?.trim() || labels.member,
    members: data.members_count ?? 1,
    household: labels.household ?? "",
    rent: typeof data.rent === "number" ? formatTaka(data.rent, locale) : "",
    deadline: data.expires_at ? formatDateTime(data.expires_at, locale) : "",
    reason: labels.reason ?? "",
    // F11: the visit's Dhaka day and times.
    day: data.starts_at ? formatVisitDay(data.starts_at, locale) : "",
    from: data.starts_at ? formatTime(data.starts_at, locale) : "",
    to: data.ends_at ? formatTime(data.ends_at, locale) : "",
    // H1: the unit, the tenancy's last day and why it ended.
    unit: data.unit_label?.trim() || "",
    date: data.ended_on ? formatDate(data.ended_on, locale) : "",
    endReason: labels.endReason ?? "",
    // H2: the receipt (rent above holds its amount), the month, rent or advance.
    kind: data.kind === "advance" ? "advance" : "rent",
    month: data.month ? formatMonth(data.month, locale) : "",
    receiptNo: typeof data.receipt_no === "number" ? formatReceiptNo(data.receipt_no, locale) : "",
    // H3: what the maintenance request is about (unit above holds the unit).
    category: labels.category ?? "",
    // H4: how many bill lines, the due day as a phrase, and the day a month is due by.
    count: typeof data.count === "number" ? data.count : 1,
    dueRule: labels.dueRule ?? "",
    dueBy: data.due_by ? formatDate(data.due_by, locale) : "",
    // H6: a cut's end (day above holds its first day) and what an alert is about.
    sameDay: data.starts_at && data.ends_at && dhakaDay(data.starts_at) !== dhakaDay(data.ends_at) ? "no" : "yes",
    endDay: data.ends_at ? formatVisitDay(data.ends_at, locale) : "",
    alertKind: labels.alertKind ?? "",
  };
}

type Messages = typeof messages;
/** The same type getTranslations("Notifications") returns, and createTranslator for emails. */
export type NotificationsTranslator = ReturnType<typeof createTranslator<Messages, "Notifications">>;
export type EnumsTranslator = ReturnType<typeof createTranslator<Messages, "Enums">>;

export type NotificationText = {
  /** A short headline (also the email subject). */
  title: string;
  /** One or two sentences in the same language. */
  body: string;
  /** The ad's own title as the poster typed it (any language), shown on its own line. */
  adTitle: string;
};

/** A notification's text in one language. */
export function describeNotification(
  n: Pick<NotificationRow, "type" | "data">,
  locale: string,
  t: NotificationsTranslator,
  tEnum: EnumsTranslator,
): NotificationText {
  const data = n.data ?? {};
  const key = notificationTextKey(n.type, data);
  const values = notificationValues(data, locale, {
    reason: data.reason ? tEnum(`declineReason.${data.reason}`) : undefined,
    household: data.household_type ? tEnum(`householdType.${data.household_type}`) : undefined,
    member: t("member"),
    endReason: data.end_reason ? tEnum(`tenancyEndReason.${data.end_reason}`) : undefined,
    category: data.category ? tEnum(`maintenanceCategory.${data.category}`) : undefined,
    dueRule:
      n.type === "rent_dues_changed" && data.change === "due_day"
        ? typeof data.due_day === "number"
          ? t(data.next_month ? "dueRuleNext" : "dueRuleSame", { day: data.due_day })
          : t("dueRuleDefault")
        : undefined,
    alertKind: data.alert_kind ? tEnum(`alertKind.${data.alert_kind}`) : undefined,
  });
  return {
    title: t(`types.${key}.title`),
    body: t(`types.${key}.body`, values),
    adTitle: data.title?.trim() || (data.listing_type ? tEnum(`listingType.${data.listing_type}`) : ""),
  };
}
