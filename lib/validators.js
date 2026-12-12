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

export const scanRequestSchema = z.object({
  imageBase64: z
    .string()
    .trim()
    .min(50, "Please upload a valid medicine image.")
    .max(5_800_000, "Image size exceeds the 4MB upload limit."),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"], {
    error: "Only JPEG, PNG, or WebP images are supported.",
  }),
  thumbnailBase64: z
    .string()
    .trim()
    .max(300_000, "Thumbnail preview is too large.")
    .optional()
    .default(""),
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
  familyMember: z.string().trim().max(60).optional().default("Self"),
  notes: z.string().trim().max(500).optional().default(""),
  sourceScanId: z.string().trim().optional().nullable().default(null),
});
