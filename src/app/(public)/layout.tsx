import { Suspense, type ReactNode } from "react";
import { PublicFooter } from "@/features/public-site/components/public-footer";
import { PublicMobileBottomNav } from "@/features/public-site/components/public-mobile-bottom-nav";
import { PublicNavbar } from "@/features/public-site/components/public-navbar";
import {
  buildRestaurantJsonLd,
  serializeJsonLd,
} from "@/lib/seo/structured-data";

export default function PublicSiteLayout({
  children,
}: {
  children: ReactNode;
}) {
  const restaurantJsonLd = serializeJsonLd(buildRestaurantJsonLd());

  return (
    <div className="flex min-h-screen flex-col bg-lc-bg pb-20 text-lc-text md:pb-0">
      <link rel="preconnect" href="https://www.youtube.com" />
      <link rel="preconnect" href="https://i.ytimg.com" />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-lc-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-md focus:outline-2 focus:outline-offset-2 focus:outline-white"
      >
        Skip to main content
      </a>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: restaurantJsonLd }}
      />
      <PublicNavbar />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
      <Suspense fallback={null}>
        <PublicFooter />
      </Suspense>
      <PublicMobileBottomNav />
    </div>
  );
}
