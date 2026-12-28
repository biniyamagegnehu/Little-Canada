import { APP_NAME } from "@/lib/constants/app";
import type {
  BusinessOpeningHourDay,
  PublicBusinessSettingsDto,
} from "@/features/business-settings/types";

export const DEFAULT_OPENING_HOURS: readonly BusinessOpeningHourDay[] = [
  { dayLabel: "Monday", isClosed: false, openTime: "07:00", closeTime: "20:00" },
  { dayLabel: "Tuesday", isClosed: false, openTime: "07:00", closeTime: "20:00" },
  { dayLabel: "Wednesday", isClosed: false, openTime: "07:00", closeTime: "20:00" },
  { dayLabel: "Thursday", isClosed: false, openTime: "07:00", closeTime: "20:00" },
  { dayLabel: "Friday", isClosed: false, openTime: "07:00", closeTime: "20:00" },
  { dayLabel: "Saturday", isClosed: false, openTime: "07:00", closeTime: "20:00" },
  { dayLabel: "Sunday", isClosed: false, openTime: "08:00", closeTime: "17:00" },
];

export const DEFAULT_BUSINESS_SETTINGS: PublicBusinessSettingsDto = {
  businessName: APP_NAME,
  tagline: "Burger • Pizza • Café",
  shortDescription: "",
  aboutIntro: "",
  phoneDisplay: "0988984865",
  email: "",
  address: "Unity University, Addis Ababa 1000",
  mapsUrl: "https://maps.app.goo.gl/59ZJbXs3Z1sMoLa27",
  mapsEmbedUrl:
    "https://maps.google.com/maps?q=9.000594,38.8060824&z=17&output=embed",
  tiktokUrl: "https://www.tiktok.com/@little.canada16",
  instagramUrl: "",
  facebookUrl: "",
  whatsappNumber: "",
  whatsappMessage:
    "Hello Little Canada, I would like to inquire about your menu.",
  logoUrl: null,
  coverImageUrl: null,
  isTemporarilyClosed: false,
  openingHours: DEFAULT_OPENING_HOURS,
};

function formatTime12Hour(hhmm: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return hhmm;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return minute === 0
    ? `${displayHour} ${period}`
    : `${displayHour}:${String(minute).padStart(2, "0")} ${period}`;
}

export function formatOpeningHourDisplay(entry: BusinessOpeningHourDay): string {
  if (entry.isClosed) return "Closed";
  return `${formatTime12Hour(entry.openTime)}–${formatTime12Hour(entry.closeTime)}`;
}

export function formatPhoneHref(phoneDisplay: string): string | null {
  const cleaned = phoneDisplay.trim().replace(/[^\d+]/g, "");
  return cleaned.length >= 7 ? `tel:${cleaned}` : null;
}

export function formatWhatsAppUrl(
  numberDigits: string,
  defaultMessage: string,
): string | null {
  const digits = numberDigits.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const msg = defaultMessage.trim();
  return msg
    ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/${digits}`;
}

export function getTikTokHandle(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/tiktok\.com\/@([^/?#]+)/i);
  return match?.[1] ? `@${match[1]}` : trimmed;
}
