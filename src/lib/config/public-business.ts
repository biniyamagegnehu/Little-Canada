import { APP_NAME } from "@/lib/constants/app";

export interface OpeningHourEntry {
  readonly dayLabel: string;
  readonly hours: string;
}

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
    readonly mapsUrl: string;
  };
  readonly phone: {
    readonly display: string;
    readonly e164: string;
  };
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
    street: "",
    city: "",
    postalCode: "",
    country: "",
    mapsUrl: "",
  },
  phone: {
    display: "",
    e164: "",
  },
  whatsapp: {
    numberDigits: "",
    defaultMessage: "Hello Little Canada, I would like to inquire about your menu.",
  },
  openingHours: [],
  social: {
    instagram: "",
    facebook: "",
    tiktok: "",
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
