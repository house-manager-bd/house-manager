"use client";

import { ImagePlus, Send, Wrench, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { raiseMaintenanceRequest } from "@/lib/actions/maintenance";
import type { ErrorKey } from "@/lib/actions/result";
import { ACCEPTED_IMAGE_TYPES, MAX_SOURCE_BYTES, compressImage } from "@/lib/images/compress";
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  MAINTENANCE_BUCKET,
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_PHOTO_MAX,
  MAINTENANCE_PHOTO_QUALITY,
  MAINTENANCE_PHOTO_SIDE,
  MAINTENANCE_PRIORITIES,
} from "@/lib/maintenance";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { MaintenanceCategory, MaintenancePriority } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/auth/form-alert";
import { FormField, fieldAria } from "@/components/auth/form-field";

type Field = "category" | "priority" | "description" | "photos";
type Picked = { file: File; preview: string };

/**
 * The tenant reports a problem (H3): what it is about, how urgent, what is
 * wrong and up to 3 photos. The photos are shrunk in the browser and
 * uploaded to the private bucket under the new request's id first; then the
 * database saves the request and tells the landlord side.
 */
export function RaiseMaintenanceForm({
  tenancyId,
  userId,
  landlordName,
}: {
  tenancyId: string;
  userId: string;
  landlordName: string;
}) {
  const t = useTranslations("Maintenance");
  const tEnum = useTranslations("Enums");
  const tCommon = useTranslations("Common");
  const router = useRouter();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<MaintenanceCategory | null>(null);
  const [priority, setPriority] = useState<MaintenancePriority>("normal");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [errors, setErrors] = useState<Partial<Record<Field, ErrorKey>>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [step, setStep] = useState<"idle" | "uploading" | "saving">("idle");
  const busy = step !== "idle";
  // One id per report, so a retry after a lost answer is not saved twice.
  const [requestId, setRequestId] = useState<string | null>(null);

  useEffect(() => {
    if (open) formRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);

  // Free the previews when the form goes away.
  const photosRef = useRef<Picked[]>([]);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  if (!open) {
    return (
      <Button className="w-fit" onClick={() => setOpen(true)} data-testid="maintenance-raise-open">
        <Wrench aria-hidden />
        {t("raiseOpen")}
      </Button>
    );
  }

  function pickPhotos(files: FileList | null) {
    if (!files?.length) return;
    const next = [...photos];
    for (const file of Array.from(files)) {
      if (next.length >= MAINTENANCE_PHOTO_MAX) {
        setErrors((e) => ({ ...e, photos: "maintenancePhotoLimit" }));
        break;
      }
      if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
        setErrors((e) => ({ ...e, photos: "imageType" }));
        continue;
      }
      if (file.size > MAX_SOURCE_BYTES) {
        setErrors((e) => ({ ...e, photos: "imageTooLarge" }));
        continue;
      }
      next.push({ file, preview: URL.createObjectURL(file) });
    }
    setPhotos(next);
  }

  function removePhoto(index: number) {
    setPhotos((list) => {
      URL.revokeObjectURL(list[index].preview);
      return list.filter((_, i) => i !== index);
    });
    setErrors((e) => ({ ...e, photos: undefined }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const next: Partial<Record<Field, ErrorKey>> = {};
    if (!category) next.category = "choiceRequired";
    const text = description.trim();
    if (text.length < DESCRIPTION_MIN) next.description = "maintenanceDescriptionShort";
    else if (text.length > DESCRIPTION_MAX) next.description = "textTooLong";
    if (photos.length > MAINTENANCE_PHOTO_MAX) next.photos = "maintenancePhotoLimit";
    setErrors(next);
    if (Object.keys(next).length || !category) return;

    const reportId = requestId ?? crypto.randomUUID();
    setRequestId(reportId);

    // 1. The photos, shrunk to about 150 KB each, into the private bucket.
    const paths: string[] = [];
    if (photos.length) {
      setStep("uploading");
      const supabase = createClient();
      try {
        for (const p of photos) {
          const blob = await compressImage(p.file, { maxSize: MAINTENANCE_PHOTO_SIDE, quality: MAINTENANCE_PHOTO_QUALITY });
          const ext = blob.type === "image/webp" ? "webp" : "jpg";
          const path = `${userId}/${reportId}/${crypto.randomUUID()}.${ext}`;
          const { error: uploadError } = await supabase.storage
            .from(MAINTENANCE_BUCKET)
            .upload(path, blob, { contentType: blob.type, upsert: false });
          if (uploadError) throw uploadError;
          paths.push(path);
        }
      } catch {
        // Take back what did go up, so nothing is left without a request.
        if (paths.length) await supabase.storage.from(MAINTENANCE_BUCKET).remove(paths);
        setStep("idle");
        setError("uploadFailed");
        return;
      }
    }

    // 2. The database saves the request and tells the landlord side.
    setStep("saving");
    const result = await raiseMaintenanceRequest({
      id: reportId,
      tenancyId,
      category,
      priority,
      description: text,
      photoPaths: paths,
    });
    if (!result.ok) {
      if (paths.length) await createClient().storage.from(MAINTENANCE_BUCKET).remove(paths);
      // A new folder for the next try (the photos are uploaded again).
      setRequestId(null);
      setStep("idle");
      const fields = result.fieldErrors as Partial<Record<Field, ErrorKey>> | undefined;
      if (fields && Object.keys(fields).length) setErrors(fields);
      else if (result.error === "maintenanceDescriptionShort") setErrors({ description: result.error });
      else if (result.error === "maintenancePhotoLimit" || result.error === "maintenancePhotoMissing")
        setErrors({ photos: result.error });
      else setError(result.error);
      if (result.error === "tenancyChanged") router.refresh();
      return;
    }
    // The action revalidated; no router.refresh, it would cancel this navigation.
    router.replace(`/dashboard/maintenance/${result.data.id}?done=raised`);
  }

  const photoHintId = `${id}-photos-hint`;

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      aria-labelledby={`${id}-title`}
      className="flex scroll-mt-24 flex-col gap-4 rounded-xl border border-primary/40 bg-background p-4 sm:p-5"
      data-testid="maintenance-raise-form"
    >
      <div className="flex flex-col gap-1">
        <h3 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
          <Wrench className="size-5 text-primary" aria-hidden />
          {t("raiseTitle")}
        </h3>
        <p className="text-sm text-muted-foreground">{t("raiseBody", { name: landlordName })}</p>
      </div>

      <fieldset
        className="flex flex-col gap-2"
        aria-invalid={errors.category ? true : undefined}
        aria-describedby={errors.category ? `${id}-category-error` : undefined}
      >
        <legend className="mb-1 text-sm font-medium">{t("categoryLegend")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {MAINTENANCE_CATEGORIES.map((c) => (
            <Tile
              key={c}
              name={`${id}-category`}
              value={c}
              checked={category === c}
              onChange={() => {
                setCategory(c);
                setErrors((e) => ({ ...e, category: undefined }));
              }}
              label={tEnum(`maintenanceCategory.${c}`)}
              disabled={busy}
            />
          ))}
        </div>
        {errors.category && <ErrorLine id={`${id}-category-error`} error={errors.category} />}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t("priorityLegend")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {MAINTENANCE_PRIORITIES.map((p) => (
            <Tile
              key={p}
              name={`${id}-priority`}
              value={p}
              checked={priority === p}
              onChange={() => setPriority(p)}
              label={tEnum(`maintenancePriority.${p}`)}
              hint={p === "urgent" ? t("priorityUrgentHint") : t("priorityNormalHint")}
              tone={p === "urgent" ? "urgent" : undefined}
              disabled={busy}
            />
          ))}
        </div>
      </fieldset>

      <FormField
        id={`${id}-description`}
        label={t("description")}
        error={errors.description}
        hint={t("descriptionHint", { min: DESCRIPTION_MIN, max: DESCRIPTION_MAX })}
      >
        <Textarea
          {...fieldAria(`${id}-description`, errors.description, "hint")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={DESCRIPTION_MAX}
          rows={4}
          placeholder={t("descriptionPlaceholder")}
          disabled={busy}
          required
        />
      </FormField>

      <div className="flex flex-col gap-2">
        <span id={`${id}-photos-label`} className="text-sm font-medium">
          {t("photosLabel", { max: MAINTENANCE_PHOTO_MAX })}
        </span>
        <div className="flex flex-wrap items-center gap-3">
          {photos.map((p, i) => (
            <span key={p.preview} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.preview} alt={t("photoAlt", { number: i + 1 })} className="size-24 rounded-lg border object-cover" />
              <button
                type="button"
                onClick={() => removePhoto(i)}
                disabled={busy}
                className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full border bg-background shadow-sm hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                aria-label={t("photoRemove", { number: i + 1 })}
              >
                <X className="size-4" aria-hidden />
              </button>
            </span>
          ))}
          {photos.length < MAINTENANCE_PHOTO_MAX && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES.join(",")}
                multiple
                className="sr-only"
                aria-labelledby={`${id}-photos-label`}
                aria-describedby={errors.photos ? `${id}-photos-error` : photoHintId}
                onChange={(e) => {
                  pickPhotos(e.target.files);
                  e.target.value = "";
                }}
                disabled={busy}
                data-testid="maintenance-photo-input"
              />
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>
                <ImagePlus aria-hidden />
                {t("photoAdd")}
              </Button>
            </>
          )}
        </div>
        {errors.photos ? (
          <ErrorLine id={`${id}-photos-error`} error={errors.photos} />
        ) : (
          <p id={photoHintId} className="text-xs text-muted-foreground">
            {t("photosHint")}
          </p>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        {t("rightsNote")}{" "}
        <Link href="/rights#repairs" className="underline underline-offset-2 hover:text-foreground">
          {t("rightsLink")}
        </Link>
      </p>

      <FormError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" disabled={busy}>
          <Send aria-hidden />
          {step === "uploading" ? t("uploading") : step === "saving" ? t("sending") : t("raiseConfirm")}
        </Button>
      </div>
    </form>
  );
}

function Tile({
  name,
  value,
  checked,
  onChange,
  label,
  hint,
  tone,
  disabled,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  hint?: string;
  tone?: "urgent";
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-2.5 text-sm transition-colors hover:bg-muted",
        "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
        tone === "urgent"
          ? "has-[:checked]:border-destructive has-[:checked]:bg-destructive/5"
          : "has-[:checked]:border-primary has-[:checked]:bg-primary/5",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className={cn("mt-0.5 size-4 shrink-0", tone === "urgent" ? "accent-destructive" : "accent-primary")}
      />
      <span className="flex min-w-0 flex-col">
        <span>{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

function ErrorLine({ id, error }: { id: string; error: ErrorKey }) {
  const t = useTranslations("Errors");
  return (
    <p id={id} className="text-sm text-destructive">
      {t(error)}
    </p>
  );
}
