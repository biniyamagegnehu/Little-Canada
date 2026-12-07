import type { Metadata } from "next";
import { Suspense } from "react";
import { getPublicMenu } from "@/features/menu/service";
import { PublicMenuBrowser } from "@/features/public-site/components/public-menu-browser";
import { PUBLIC_BUSINESS_CONFIG } from "@/lib/config/public-business";
import { buildPublicPageMetadata } from "@/lib/seo/public-metadata";

export const metadata: Metadata = buildPublicPageMetadata({
  title: "Menu",
  description: `Explore the ${PUBLIC_BUSINESS_CONFIG.businessName} menu of freshly prepared burgers, stone-baked pizzas, and café items.`,
  path: "/menu",
});

async function PublicMenuLoader() {
  const menu = await getPublicMenu();
  const activeCategories = menu.categories.filter(
    (category) => category.products.length > 0,
  );
  return <PublicMenuBrowser categories={activeCategories} />;
}

function PublicMenuFallback() {
  return (
    <div className="space-y-6">
      <div className="h-28 animate-pulse rounded-2xl border border-lc-border bg-lc-surface" />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-72 animate-pulse rounded-2xl border border-lc-border bg-lc-surface"
          />
        ))}
      </div>
    </div>
  );
}

export default function PublicMenuPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <header className="mb-10 max-w-2xl space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
          {PUBLIC_BUSINESS_CONFIG.tagline}
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-lc-text sm:text-4xl">
          Our Menu
        </h1>
        <p className="text-base leading-relaxed text-lc-text-secondary">
          Browse our current selection of burgers, pizzas, and café items.
          Dining in? Scan the QR code at your table to place your order
          directly with our kitchen.
        </p>
      </header>

      <Suspense fallback={<PublicMenuFallback />}>
        <PublicMenuLoader />
      </Suspense>
    </div>
  );
}
