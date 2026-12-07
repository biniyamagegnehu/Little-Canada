import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getPublicMenu } from "@/features/menu/service";
import { PUBLIC_BUSINESS_CONFIG } from "@/lib/config/public-business";
import { PUBLIC_GALLERY_ITEMS } from "@/lib/config/public-gallery";
import { buildPublicPageMetadata } from "@/lib/seo/public-metadata";

export const metadata: Metadata = buildPublicPageMetadata({
  title: "About",
  description: `Learn about ${PUBLIC_BUSINESS_CONFIG.businessName} — freshly prepared burgers, stone-baked pizzas, and café hospitality.`,
  path: "/about",
});

async function OurFoodCategoriesLoader() {
  const menu = await getPublicMenu();
  const activeCategories = menu.categories.filter(
    (category) => category.products.length > 0,
  );

  if (activeCategories.length === 0) {
    return null;
  }

  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {activeCategories.map((category) => (
        <div
          key={category.id}
          className="rounded-2xl border border-lc-border bg-lc-surface p-5"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-lc-primary">
            {category.products.length}{" "}
            {category.products.length === 1 ? "item" : "items"}
          </p>
          <h3 className="mt-1.5 text-lg font-semibold text-lc-text">
            {category.name}
          </h3>
          {category.description ? (
            <p className="mt-1.5 text-sm leading-relaxed text-lc-text-secondary">
              {category.description}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function OurFoodCategoriesFallback() {
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <div
          key={index}
          className="h-28 animate-pulse rounded-2xl border border-lc-border bg-lc-surface"
        />
      ))}
    </div>
  );
}

export default function PublicAboutPage() {
  const featureImage = PUBLIC_GALLERY_ITEMS[0] ?? null;
  const configuredDescription = PUBLIC_BUSINESS_CONFIG.shortDescription.trim();

  return (
    <div>
      {/* 1. Page Hero */}
      <section
        aria-labelledby="about-hero-heading"
        className="border-b border-lc-border bg-lc-surface py-14 sm:py-20"
      >
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="space-y-4 lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
              {PUBLIC_BUSINESS_CONFIG.tagline}
            </p>
            <h1
              id="about-hero-heading"
              className="text-3xl font-bold tracking-tight text-lc-text sm:text-5xl"
            >
              About {PUBLIC_BUSINESS_CONFIG.businessName}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-lc-text-secondary sm:text-lg">
              {configuredDescription ||
                "A welcoming burger, pizza, and café dining space focused on freshly prepared food and attentive table service."}
            </p>
          </div>

          <div className="lg:col-span-5">
            {featureImage ? (
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-lc-border bg-lc-surface-muted">
                <Image
                  src={featureImage.src}
                  alt={featureImage.alt}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 40vw"
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="relative flex aspect-[4/3] items-end overflow-hidden rounded-2xl border border-lc-border bg-[radial-gradient(circle_at_top_right,rgba(198,40,40,0.22),transparent_55%),linear-gradient(135deg,var(--lc-surface-muted),var(--lc-surface))] p-6 sm:p-8">
                <div className="space-y-2">
                  <span className="inline-block h-1 w-10 rounded-full bg-lc-primary" />
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lc-primary">
                    {PUBLIC_BUSINESS_CONFIG.businessName}
                  </p>
                  <p className="text-lg font-semibold text-lc-text">
                    {PUBLIC_BUSINESS_CONFIG.tagline}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Our Story */}
      <section
        aria-labelledby="our-story-heading"
        className="border-b border-lc-border bg-lc-bg py-14 sm:py-20"
      >
        <div className="mx-auto max-w-4xl space-y-5 px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
            Our Story
          </p>
          <h2
            id="our-story-heading"
            className="text-2xl font-bold tracking-tight text-lc-text sm:text-3xl"
          >
            Simple, honest food made fresh for every table.
          </h2>
          {/* Temporary neutral placeholder until client-approved story is provided */}
          <p className="text-base leading-relaxed text-lc-text-secondary sm:text-lg">
            {configuredDescription ||
              "At Little Canada, our focus is on straightforward hospitality: freshly cooked burgers, stone-baked pizzas, and café drinks served in a comfortable neighbourhood setting. (Placeholder copy — awaiting client-approved story.)"}
          </p>
        </div>
      </section>

      {/* 3. Our Food */}
      <section
        aria-labelledby="our-food-heading"
        className="border-b border-lc-border bg-lc-surface py-14 sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
                Our Food
              </p>
              <h2
                id="our-food-heading"
                className="text-2xl font-bold tracking-tight text-lc-text sm:text-3xl"
              >
                Burgers, Pizzas &amp; Café Classics
              </h2>
              <p className="text-base leading-relaxed text-lc-text-secondary">
                Explore what our kitchen is serving today, from grilled burgers
                to stone-baked pizzas and café favourites.
              </p>
            </div>

            <Link
              href="/menu"
              className="inline-flex min-h-11 items-center justify-center self-start rounded-lg bg-lc-primary px-5 py-2.5 text-sm font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:self-auto"
            >
              Browse Full Menu
            </Link>
          </div>

          <Suspense fallback={<OurFoodCategoriesFallback />}>
            <OurFoodCategoriesLoader />
          </Suspense>
        </div>
      </section>

      {/* 4. Visit Us */}
      <section
        aria-labelledby="visit-us-heading"
        className="bg-lc-bg py-14 sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-lc-border bg-lc-surface p-8 sm:flex-row sm:items-center sm:p-10">
            <div className="max-w-xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
                Visit Us
              </p>
              <h2
                id="visit-us-heading"
                className="text-2xl font-bold tracking-tight text-lc-text sm:text-3xl"
              >
                Join us for dine-in service
              </h2>
              <p className="text-sm leading-relaxed text-lc-text-secondary sm:text-base">
                Check our location, opening hours, and direct contact options
                before you visit.
              </p>
            </div>

            <Link
              href="/contact"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-lc-border bg-lc-bg px-5 py-2.5 text-sm font-semibold text-lc-text transition-colors hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
            >
              Contact &amp; Location
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
