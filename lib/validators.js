import { z } from "zod";

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(80, "Name cannot exceed 80 characters."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password cannot exceed 128 characters."),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const scanRequestSchema = z
  .object({
    scanMode: z
      .enum(["strip", "medicine", "prescription"])
      .optional()
      .default("strip"),
    prescriptionText: z.string().trim().max(4000).optional().default(""),
    imageBase64: z
      .string()
      .trim()
      .max(5_800_000, "Image size exceeds the 4MB upload limit.")
      .optional()
      .default(""),
    mimeType: z
      .enum(["image/jpeg", "image/png", "image/webp"], {
        error: "Only JPEG, PNG, or WebP images are supported.",
      })
      .optional()
      .default("image/jpeg"),
    secondaryImageBase64: z
      .string()
      .trim()
      .max(5_800_000, "Secondary image exceeds the 4MB upload limit.")
      .optional()
      .nullable()
      .default(null),
    secondaryMimeType: z
      .enum(["image/jpeg", "image/png", "image/webp"])
      .optional()
      .nullable()
      .default(null),
    thumbnailBase64: z
      .string()
      .trim()
      .max(300_000, "Thumbnail preview is too large.")
      .optional()
      .default(""),
    medicineName: z
      .string()
      .trim()
      .max(160, "Medicine name is too long.")
      .optional()
      .default(""),
    fileName: z.string().trim().max(160).optional().default(""),
    ocrText: z.string().trim().max(6000).optional().default(""),
  })
  .refine(
    (data) =>
      Boolean(
        (data.imageBase64 && data.imageBase64.length >= 50) ||
          (data.medicineName && data.medicineName.length >= 2) ||
          (data.prescriptionText && data.prescriptionText.length >= 2) ||
          (data.ocrText && data.ocrText.length >= 2)
      ),
    {
      message: "Please upload a medicine photo or type a medicine name.",
    }
  );

export const multiInteractionSchema = z.object({
  medicines: z
    .array(z.string().trim().min(1, "Medicine name cannot be empty.").max(120))
    .min(2, "Enter at least 2 medicines to check interactions.")
    .max(4, "You can compare up to 4 medicines at a time."),
});

export const genericFinderSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, "Enter at least 2 characters of a brand or generic salt.")
    .max(140, "Search query is too long."),
});

export const symptomCheckSchema = z.object({
  symptoms: z
    .string()
    .trim()
    .min(2, "Please describe at least one symptom (English, Roman Urdu, or Urdu).")
    .max(500, "Symptom description cannot exceed 500 characters."),
});

export const interactionCheckSchema = z.object({
  medicineName: z.string().trim().max(120).optional().default(""),
  genericFormula: z.string().trim().max(180).optional().default(""),
  familyMember: z.string().trim().max(60).optional().default("All"),
  useAi: z.boolean().optional().default(true),
});

const optionalQuantitySchema = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((val, ctx) => {
    if (val === null || val === undefined || String(val).trim() === "") {
      return null;
    }
    const num = Number(val);
    if (Number.isNaN(num) || num < 0 || num > 10000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Quantity must be a non-negative number.",
      });
      return z.NEVER;
    }
    return Math.floor(num);
  });

export const cabinetItemCreateSchema = z.object({
  medicineName: z
    .string()
    .trim()
    .min(1, "Medicine name is required.")
    .max(120, "Medicine name is too long."),
  genericFormula: z.string().trim().max(180).optional().default(""),
  expiryDate: z.string().trim().max(60).optional().default("Unreadable"),
  expiryStatus: z
    .enum(["safe", "expiring_soon", "expired", "unreadable"])
    .optional()
    .default("unreadable"),
  dosageSchedule: z.string().trim().max(240).optional().default(""),
  quantity: optionalQuantitySchema.default(null),
  familyMember: z.string().trim().max(60).optional().default("Self"),
  notes: z.string().trim().max(500).optional().default(""),
  sourceScanId: z.string().trim().optional().nullable().default(null),
});

export const cabinetItemUpdateSchema = z
  .object({
    medicineName: z
      .string()
      .trim()
      .min(1, "Medicine name cannot be empty.")
      .max(120, "Medicine name is too long.")
      .optional(),
    genericFormula: z.string().trim().max(180).optional(),
    expiryDate: z.string().trim().max(60).optional(),
    expiryStatus: z
      .enum(["safe", "expiring_soon", "expired", "unreadable"])
      .optional(),
    dosageSchedule: z.string().trim().max(240).optional(),
    quantity: optionalQuantitySchema,
    familyMember: z.string().trim().min(1).max(60).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const settingsUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(80, "Name cannot exceed 80 characters.")
      .optional(),
    preferredLanguage: z.enum(["en", "ur"]).optional(),
    currentPassword: z.string().optional(),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(128, "New password cannot exceed 128 characters.")
      .optional(),
  })
  .refine(
    (data) => {
      if (data.newPassword && !data.currentPassword) {
        return false;
      }
      return true;
    },
    {
      message: "Current password is required to set a new password.",
      path: ["currentPassword"],
    }
  );
