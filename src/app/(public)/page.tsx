import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AboutPreviewSection } from "@/features/public-site/components/about-preview-section";
import { ContactHoursSection } from "@/features/public-site/components/contact-hours-section";
import { FeaturedMenuSection } from "@/features/public-site/components/featured-menu-section";
import { GalleryPreviewSection } from "@/features/public-site/components/gallery-preview-section";
import { HeroVideoSection } from "@/features/public-site/components/hero-video-section";
import {
  WELCOME_IMAGE_PATHS,
  WelcomeSection,
} from "@/features/public-site/components/welcome-section";
import { PUBLIC_BUSINESS_CONFIG } from "@/lib/config/public-business";
import { buildPublicPageMetadata } from "@/lib/seo/public-metadata";

export const metadata: Metadata = buildPublicPageMetadata({
  title: `${PUBLIC_BUSINESS_CONFIG.businessName} | ${PUBLIC_BUSINESS_CONFIG.tagline}`,
  description:
    "Discover Little Canada — handcrafted burgers, stone-baked pizzas, and café hospitality.",
  path: "/",
  useRawTitle: true,
});

function publicAssetExists(assetPath: string): boolean {
  if (!assetPath.startsWith("/")) return false;
  const relative = assetPath.slice(1);
  return existsSync(join(process.cwd(), "public", relative));
}

function FeaturedMenuFallback() {
  return (
    <section
      aria-label="Loading featured menu"
      className="border-b border-lc-border bg-lc-bg py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="space-y-2">
          <div className="h-3 w-28 animate-pulse rounded bg-lc-surface-muted" />
          <div className="h-9 w-56 animate-pulse rounded bg-lc-surface-muted" />
        </div>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-72 animate-pulse rounded-2xl border border-lc-border bg-lc-surface"
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export default function PublicHomePage() {
  const { provider, videoSrc, posterSrc } = PUBLIC_BUSINESS_CONFIG.heroMedia;
  const hasVideoAsset =
    provider === "mp4" ? publicAssetExists(videoSrc) : false;
  const hasPosterAsset = publicAssetExists(posterSrc);
  const imageAvailability = {
    exterior: publicAssetExists(WELCOME_IMAGE_PATHS.exterior),
    seating: publicAssetExists(WELCOME_IMAGE_PATHS.seating),
    interior: publicAssetExists(WELCOME_IMAGE_PATHS.interior),
  };

  return (
    <>
      <HeroVideoSection
        hasVideoAsset={hasVideoAsset}
        hasPosterAsset={hasPosterAsset}
      />
      <WelcomeSection imageAvailability={imageAvailability} />
      <Suspense fallback={<FeaturedMenuFallback />}>
        <FeaturedMenuSection />
      </Suspense>
      <AboutPreviewSection />
      <GalleryPreviewSection />
      <Suspense fallback={null}>
        <ContactHoursSection />
      </Suspense>
    </>
  );
}
