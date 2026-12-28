import { z } from "zod";
import { BUSINESS_DAYS } from "@/features/business-settings/types";

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function isSafeHttpOrRelativeUrl(value: string): boolean {
  if (value === "") return true;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isSafeHttpUrl(value: string): boolean {
  if (value === "") return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(500, "URL must not exceed 500 characters.")
  .refine(isSafeHttpUrl, {
    message: "URL must start with https:// or http://.",
  });

export const optionalAssetUrlSchema = z
  .string()
  .trim()
  .max(500, "Image path must not exceed 500 characters.")
  .refine(isSafeHttpOrRelativeUrl, {
    message: "Image URL must start with https://, http://, or /.",
  })
  .nullable()
  .optional()
  .transform((val) => {
    if (!val || val.length === 0) return null;
    return val;
  });

export const phoneSchema = z
  .string()
  .trim()
  .max(30, "Phone number must not exceed 30 characters.")
  .refine(
    (val) => {
      if (val === "") return true;
      return /^[+\d\s\-()]{7,30}$/.test(val);
    },
    { message: "Please enter a valid phone number." },
  );

export const openingHourDaySchema = z
  .object({
    dayLabel: z.enum(BUSINESS_DAYS),
    isClosed: z.boolean(),
    openTime: z.string().trim().regex(HHMM_REGEX, "Use HH:mm 24-hour format."),
    closeTime: z.string().trim().regex(HHMM_REGEX, "Use HH:mm 24-hour format."),
  })
  .refine(
    (entry) => entry.isClosed || entry.closeTime > entry.openTime,
    {
      path: ["closeTime"],
      message: "Closing time must be later than opening time.",
    },
  );

export const openingHoursListSchema = z
  .array(openingHourDaySchema)
  .length(7, "Opening hours must include all 7 days of the week.")
  .refine(
    (list) => new Set(list.map((d) => d.dayLabel)).size === 7,
    { message: "Each day of the week must appear exactly once." },
  );

export const updateBusinessSettingsSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, "Business name must be at least 2 characters.")
    .max(100, "Business name must not exceed 100 characters.")
    .optional(),
  tagline: z.string().trim().max(120).optional(),
  shortDescription: z.string().trim().max(500).optional(),
  aboutIntro: z.string().trim().max(1500).optional(),
  phoneDisplay: phoneSchema.optional(),
  email: z
    .string()
    .trim()
    .max(150)
    .refine(
      (val) => val === "" || z.string().email().safeParse(val).success,
      { message: "Please enter a valid email address." },
    )
    .optional(),
  address: z.string().trim().max(250).optional(),
  mapsUrl: safeHttpUrlSchema.optional(),
  mapsEmbedUrl: safeHttpUrlSchema.optional(),
  tiktokUrl: safeHttpUrlSchema.optional(),
  instagramUrl: safeHttpUrlSchema.optional(),
  facebookUrl: safeHttpUrlSchema.optional(),
  whatsappNumber: z
    .string()
    .trim()
    .max(20)
    .refine((val) => val === "" || /^\d{7,15}$/.test(val.replace(/\D/g, "")), {
      message: "WhatsApp number must contain 7 to 15 digits.",
    })
    .optional(),
  whatsappMessage: z.string().trim().max(300).optional(),
  logoUrl: optionalAssetUrlSchema,
  coverImageUrl: optionalAssetUrlSchema,
  isTemporarilyClosed: z.boolean().optional(),
  openingHours: openingHoursListSchema.optional(),
});

export type UpdateBusinessSettingsInput = z.infer<
  typeof updateBusinessSettingsSchema
>;
