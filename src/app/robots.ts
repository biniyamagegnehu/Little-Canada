import type { MetadataRoute } from "next";
import {
  getPublicSiteUrl,
  PUBLIC_BUSINESS_CONFIG,
} from "@/lib/config/public-business";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getPublicSiteUrl(PUBLIC_BUSINESS_CONFIG);

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/menu", "/about", "/gallery", "/contact"],
        disallow: [
          "/admin",
          "/staff",
          "/kitchen",
          "/login",
          "/t/",
          "/track/",
          "/api/",
          "/api-docs",
        ],
      },
    ],
    ...(siteUrl ? { sitemap: `${siteUrl.origin}/sitemap.xml` } : {}),
  };
}
