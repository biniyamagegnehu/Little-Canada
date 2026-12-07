import type { Metadata } from "next";
import {
  getPublicSiteUrl,
  PUBLIC_BUSINESS_CONFIG,
} from "@/lib/config/public-business";

interface PublicMetadataOptions {
  title: string;
  description: string;
  path: "/" | "/menu" | "/about" | "/gallery" | "/contact";
  useRawTitle?: boolean;
}

export function buildPublicPageMetadata({
  title,
  description,
  path,
  useRawTitle = false,
}: PublicMetadataOptions): Metadata {
  const siteUrl = getPublicSiteUrl(PUBLIC_BUSINESS_CONFIG);
  const fullTitle = useRawTitle
    ? title
    : `${title} | ${PUBLIC_BUSINESS_CONFIG.businessName}`;

  const canonicalUrl = siteUrl ? new URL(path, siteUrl).toString() : undefined;

  return {
    ...(siteUrl ? { metadataBase: siteUrl } : {}),
    title: useRawTitle ? { absolute: title } : title,
    description,
    ...(canonicalUrl ? { alternates: { canonical: canonicalUrl } } : {}),
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      title: fullTitle,
      description,
      type: "website",
      siteName: PUBLIC_BUSINESS_CONFIG.businessName,
      ...(canonicalUrl ? { url: canonicalUrl } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
    },
  };
}
