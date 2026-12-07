import type {
  MaintenanceAnswer,
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceStatus,
} from "@/types/database";

// H3 maintenance requests: the rules both the forms and the server use,
// without zod (client components import this file). The database functions
// raise_maintenance_request and update_maintenance_request check them again.

/** The same codes as maintenance_requests.category, in the order the form shows them. */
export const MAINTENANCE_CATEGORIES = [
  "plumbing",
  "water",
  "electrical",
  "gas",
  "doors_windows",
  "walls_roof",
  "lift_generator",
  "pests",
  "common_area",
  "other",
] as const satisfies readonly MaintenanceCategory[];

export const MAINTENANCE_PRIORITIES = ["normal", "urgent"] as const satisfies readonly MaintenancePriority[];

export const MAINTENANCE_ANSWERS = ["in_progress", "done", "declined"] as const satisfies readonly MaintenanceAnswer[];

/** Private bucket for the photos (only the tenancy's two sides read them). */
export const MAINTENANCE_BUCKET = "maintenance-photos";
export const MAINTENANCE_PHOTO_MAX = 3;
/** Photos are shrunk to this longest side before upload (about 150 KB). */
export const MAINTENANCE_PHOTO_SIDE = 1280;
export const MAINTENANCE_PHOTO_QUALITY = 0.8;
export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 1000;
export const NOTE_MIN = 3;
export const NOTE_MAX = 500;
/** Also in the database: open requests per tenancy, and new ones per tenancy a day. */
export const OPEN_LIMIT = 10;
export const DAILY_LIMIT = 5;

/** Still waiting for the landlord side to finish. */
export function isOpenStatus(status: MaintenanceStatus) {
  return status === "open" || status === "in_progress";
}

/** What the landlord side can choose next; in_progress again is a progress note. */
export function answersFor(status: MaintenanceStatus): MaintenanceAnswer[] {
  if (status === "open" || status === "in_progress") return ["in_progress", "done", "declined"];
  return [];
}

/** A note is needed to decline, and for a progress note (in progress again). */
export function noteRequired(current: MaintenanceStatus, answer: MaintenanceAnswer) {
  return answer === "declined" || (answer === "in_progress" && current === "in_progress");
}

/** A photo's place in the bucket: <tenant id>/<request id>/<random id>.<ext>. */
export const PHOTO_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg)$/i;
