export const BUSINESS_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export type BusinessDayName = (typeof BUSINESS_DAYS)[number];

export interface BusinessOpeningHourDay {
  readonly dayLabel: BusinessDayName;
  readonly isClosed: boolean;
  /** 24-hour time in HH:mm format, e.g. "07:00". */
  readonly openTime: string;
  /** 24-hour time in HH:mm format, e.g. "20:00". */
  readonly closeTime: string;
}

export interface PublicBusinessSettingsDto {
  readonly businessName: string;
  readonly tagline: string;
  readonly shortDescription: string;
  readonly aboutIntro: string;
  readonly phoneDisplay: string;
  readonly email: string;
  readonly address: string;
  readonly mapsUrl: string;
  readonly mapsEmbedUrl: string;
  readonly tiktokUrl: string;
  readonly instagramUrl: string;
  readonly facebookUrl: string;
  readonly whatsappNumber: string;
  readonly whatsappMessage: string;
  readonly logoUrl: string | null;
  readonly coverImageUrl: string | null;
  readonly isTemporarilyClosed: boolean;
  readonly openingHours: readonly BusinessOpeningHourDay[];
}

export interface BusinessSettingsDto extends PublicBusinessSettingsDto {
  readonly id: string;
  readonly updatedAt: string;
}
