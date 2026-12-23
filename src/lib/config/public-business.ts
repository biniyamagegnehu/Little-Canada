import { APP_NAME } from "@/lib/constants/app";

export interface OpeningHourEntry {
  readonly dayLabel: string;
  /** e.g. "10:00 AM – 10:00 PM" or "Closed". Leave empty when unconfirmed. */
  readonly hours: string;
  /** Set `true` for days the café is closed. */
  readonly isClosed?: boolean;
}

export const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export interface SocialLinksConfig {
  readonly instagram: string;
  readonly facebook: string;
  readonly tiktok: string;
}

export type HeroVideoProvider = "youtube" | "mp4";

export interface HeroMediaConfig {
  readonly provider: HeroVideoProvider;
  /** YouTube video ID when `provider === "youtube"` (e.g. "Y8QpDHaw990"). */
  readonly youtubeVideoId: string;
  /** Local `/videos/...` or hosted MP4 path when `provider === "mp4"`. */
  readonly videoSrc: string;
  readonly posterSrc: string;
  readonly alt: string;
  /** Set to `false` to disable background video playback and show poster fallback only. */
  readonly enableBackgroundPlayback: boolean;
}

export interface PublicBusinessConfig {
  readonly businessName: string;
  readonly tagline: string;
  /** TBD: Set canonical production domain (e.g. "https://littlecanada.com") once confirmed. */
  readonly siteUrl: string;
  /** TBD: Replace with client-approved short business description. */
  readonly shortDescription: string;
  readonly address: {
    readonly street: string;
    readonly city: string;
    readonly postalCode: string;
    readonly country: string;
    /** Direct Google Maps / directions link opened by "Get Directions". */
    readonly mapsUrl: string;
    /** Valid Google Maps iframe embed URL (do not pass a short link directly). */
    readonly mapsEmbedUrl: string;
    /** Optional decimal coordinates used as fallback for map embed and directions. */
    readonly latitude: number | null;
    readonly longitude: number | null;
  };
  readonly phone: {
    readonly display: string;
    readonly e164: string;
  };
  /** Optional public inquiry email address. */
  readonly email: string;
  readonly whatsapp: {
    /** Digits only in international format (no '+' or spaces), e.g. "14165550199". */
    readonly numberDigits: string;
    readonly defaultMessage: string;
  };
  /** TBD: Populate once client confirms official opening hours. */
  readonly openingHours: readonly OpeningHourEntry[];
  /** TBD: Populate with official social profile URLs when confirmed. */
  readonly social: SocialLinksConfig;
  readonly heroMedia: HeroMediaConfig;
}

export const PUBLIC_BUSINESS_CONFIG: PublicBusinessConfig = {
  businessName: APP_NAME,
  tagline: "Burger • Pizza • Café",
  siteUrl: "",
  shortDescription: "",
  address: {
    street: "Unity University",
    city: "Addis Ababa",
    postalCode: "1000",
    country: "",
    mapsUrl: "https://maps.app.goo.gl/59ZJbXs3Z1sMoLa27",
    mapsEmbedUrl:
      "https://maps.google.com/maps?q=9.000594,38.8060824&z=17&output=embed",
    latitude: 9.000594,
    longitude: 38.8060824,
  },
  phone: {
    display: "0988984865",
    e164: "0988984865",
  },
  email: "",
  whatsapp: {
    numberDigits: "",
    defaultMessage: "Hello Little Canada, I would like to inquire about your menu.",
  },
  openingHours: [
    { dayLabel: "Wednesday", hours: "7 AM–8 PM" },
    { dayLabel: "Thursday", hours: "7 AM–8 PM" },
    { dayLabel: "Friday", hours: "7 AM–8 PM" },
    { dayLabel: "Saturday", hours: "7 AM–8 PM" },
    { dayLabel: "Sunday", hours: "8 AM–5 PM" },
    { dayLabel: "Monday", hours: "7 AM–8 PM" },
    { dayLabel: "Tuesday", hours: "7 AM–8 PM" },
  ],
  social: {
    instagram: "",
    facebook: "",
    tiktok: "https://www.tiktok.com/@little.canada16",
  },
  heroMedia: {
    provider: "youtube",
    youtubeVideoId: "Y8QpDHaw990",
    videoSrc: "/videos/hero-demo.mp4",
    posterSrc: "/images/hero/hero-poster.webp",
    alt: "Little Canada café and kitchen",
    enableBackgroundPlayback: true,
  },
};

/**
 * Returns a valid WhatsApp click-to-chat URL only when a real numeric
 * international WhatsApp number is configured. Returns `null` for empty/TBD values.
 */
export function getWhatsAppChatUrl(
  config: PublicBusinessConfig = PUBLIC_BUSINESS_CONFIG,
  customMessage?: string,
): string | null {
  const digits = config.whatsapp.numberDigits.replace(/\D/g, "");
  if (digits.length < 7) {
    return null;
  }

  const message = (customMessage ?? config.whatsapp.defaultMessage).trim();
  const baseUrl = `https://wa.me/${digits}`;
  return message ? `${baseUrl}?text=${encodeURIComponent(message)}` : baseUrl;
}

/**
 * Returns a `tel:` href only when a real phone number is configured.
 */
export function getPhoneHref(
  config: PublicBusinessConfig = PUBLIC_BUSINESS_CONFIG,
): string | null {
  const cleaned = config.phone.e164.trim();
  return cleaned.length > 0 ? `tel:${cleaned}` : null;
}

export interface ConfiguredSocialLink {
  readonly key: keyof SocialLinksConfig;
  readonly label: string;
  readonly url: string;
}

const SOCIAL_LABELS: Record<keyof SocialLinksConfig, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
};

/**
 * Returns only social links that have a real non-empty URL configured.
 */
export function getConfiguredSocialLinks(
  config: PublicBusinessConfig = PUBLIC_BUSINESS_CONFIG,
): ConfiguredSocialLink[] {
  const entries: ConfiguredSocialLink[] = [];
  for (const key of Object.keys(SOCIAL_LABELS) as Array<keyof SocialLinksConfig>) {
    const url = config.social[key].trim();
    if (url.length > 0) {
      entries.push({
        key,
        label: SOCIAL_LABELS[key],
        url,
      });
    }
  }
  return entries;
}

/**
 * Returns the configured production site URL only when a real domain is set
 * in `PUBLIC_BUSINESS_CONFIG.siteUrl` (never fabricates a domain).
 */
export function getPublicSiteUrl(
  config: PublicBusinessConfig = PUBLIC_BUSINESS_CONFIG,
): URL | null {
  const raw = config.siteUrl.trim();
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/**
 * Returns a single formatted address string, or `""` if no address fields are set.
 */
export function getFormattedAddress(
  config: PublicBusinessConfig = PUBLIC_BUSINESS_CONFIG,
): string {
  const street = config.address.street.trim();
  const city = config.address.city.trim();
  const postalCode = config.address.postalCode.trim();
  const country = config.address.country.trim();
  const cityPostal = [city, postalCode].filter(Boolean).join(" ");
  return [street, cityPostal, country].filter(Boolean).join(", ");
}

/**
 * Returns a `mailto:` href only when a real email address is configured.
 */
export function getEmailHref(
  config: PublicBusinessConfig = PUBLIC_BUSINESS_CONFIG,
): string | null {
  const email = config.email.trim();
  return email.includes("@") ? `mailto:${email}` : null;
}

/**
 * Returns true when valid finite latitude and longitude coordinates are configured.
 */
export function hasValidCoordinates(
  config: PublicBusinessConfig = PUBLIC_BUSINESS_CONFIG,
): boolean {
  const { latitude, longitude } = config.address;
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/**
 * Returns a directions URL from `address.mapsUrl`, or falls back to a
 * coordinates-based Google Maps search link when valid coordinates are set.
 */
export function getDirectionsUrl(
  config: PublicBusinessConfig = PUBLIC_BUSINESS_CONFIG,
): string | null {
  const explicitUrl = config.address.mapsUrl.trim();
  if (explicitUrl.length > 0) {
    return explicitUrl;
  }
  if (hasValidCoordinates(config)) {
    return `https://www.google.com/maps/search/?api=1&query=${config.address.latitude},${config.address.longitude}`;
  }
  return null;
}

/**
 * Returns the configured Google Maps embed URL, or constructs one from valid
 * coordinates when no explicit embed URL is provided.
 */
export function getMapEmbedUrl(
  config: PublicBusinessConfig = PUBLIC_BUSINESS_CONFIG,
): string | null {
  const explicitEmbed = config.address.mapsEmbedUrl.trim();
  if (explicitEmbed.length > 0) {
    return explicitEmbed;
  }
  if (!hasValidCoordinates(config)) {
    return null;
  }
  const lat = config.address.latitude as number;
  const lng = config.address.longitude as number;
  return `https://maps.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}&z=17&output=embed`;
}
