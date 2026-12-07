import type { MetadataRoute } from "next";
import {
  getPublicSiteUrl,
  PUBLIC_BUSINESS_CONFIG,
} from "@/lib/config/public-business";
import { DEFAULT_APP_URL } from "@/lib/constants/app";

const PUBLIC_SITEMAP_PATHS = [
  { path: "/", priority: 1.0 },
  { path: "/menu", priority: 0.9 },
  { path: "/about", priority: 0.7 },
  { path: "/gallery", priority: 0.7 },
  { path: "/contact", priority: 0.8 },
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  // Uses configured production domain when available; falls back to DEFAULT_APP_URL placeholder
  const baseOrigin =
    getPublicSiteUrl(PUBLIC_BUSINESS_CONFIG)?.origin ?? DEFAULT_APP_URL;

  return PUBLIC_SITEMAP_PATHS.map((entry) => ({
    url: `${baseOrigin}${entry.path}`,
    changeFrequency: "weekly",
    priority: entry.priority,
  }));
}
