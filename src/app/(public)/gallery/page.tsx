import type { Metadata } from "next";
import { GalleryGrid } from "@/features/public-site/components/gallery-grid";
import { PUBLIC_BUSINESS_CONFIG } from "@/lib/config/public-business";
import { PUBLIC_GALLERY_ITEMS } from "@/lib/config/public-gallery";
import { buildPublicPageMetadata } from "@/lib/seo/public-metadata";

export const metadata: Metadata = buildPublicPageMetadata({
  title: "Gallery",
  description: `Food and café atmosphere gallery for ${PUBLIC_BUSINESS_CONFIG.businessName}.`,
  path: "/gallery",
});

export default function PublicGalleryPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <header className="mb-10 max-w-2xl space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
          Atmosphere &amp; Plates
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-lc-text sm:text-4xl">
          Gallery
        </h1>
        <p className="text-base leading-relaxed text-lc-text-secondary">
          A closer look at our kitchen, dishes, and dining space at{" "}
          {PUBLIC_BUSINESS_CONFIG.businessName}.
        </p>
      </header>

      <GalleryGrid items={PUBLIC_GALLERY_ITEMS} />
    </div>
  );
}
