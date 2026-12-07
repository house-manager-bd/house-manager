import { z } from "zod";
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  MAINTENANCE_ANSWERS,
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_PHOTO_MAX,
  MAINTENANCE_PRIORITIES,
  NOTE_MAX,
  PHOTO_PATH,
} from "@/lib/maintenance";
import { tenancyIdSchema } from "./tenancy";

// H3 maintenance requests. The database functions repeat every check (and
// that the caller is the tenant or the landlord side, the photos, the limits
// and what can follow what).

export const maintenanceIdSchema = z.uuid("generic");

export const raiseMaintenanceSchema = z.object({
  /** Made by the browser, so the photos can be uploaded to its folder first. */
  id: maintenanceIdSchema,
  tenancyId: tenancyIdSchema,
  category: z.enum(MAINTENANCE_CATEGORIES, { error: "choiceRequired" }),
  priority: z.enum(MAINTENANCE_PRIORITIES, { error: "choiceRequired" }),
  description: z
    .string()
    .trim()
    .min(DESCRIPTION_MIN, "maintenanceDescriptionShort")
    .max(DESCRIPTION_MAX, "textTooLong"),
  photoPaths: z
    .array(z.string().regex(PHOTO_PATH, "maintenancePhotoMissing"))
    .max(MAINTENANCE_PHOTO_MAX, "maintenancePhotoLimit"),
});

export type RaiseMaintenanceInput = z.input<typeof raiseMaintenanceSchema>;

export const updateMaintenanceSchema = z.object({
  id: maintenanceIdSchema,
  status: z.enum(MAINTENANCE_ANSWERS, { error: "choiceRequired" }),
  note: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().trim().max(NOTE_MAX, "textTooLong").nullable().optional(),
  ),
});

export type UpdateMaintenanceInput = z.input<typeof updateMaintenanceSchema>;
