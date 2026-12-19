import { existsSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { getPublicMenu } from "@/features/menu/service";
import {
  FeaturedMenuCarousel,
  type FeaturedMenuCarouselItem,
} from "@/features/public-site/components/featured-menu-carousel";
import {
  FEATURED_MENU_CONFIG,
  resolveFeaturedProductImage,
} from "@/lib/config/public-featured-menu";

function publicAssetExists(assetPath: string): boolean {
  if (!assetPath.startsWith("/")) return false;
  const relative = assetPath.slice(1);
  return existsSync(join(process.cwd(), "public", relative));
}

export async function FeaturedMenuSection() {
  const menu = await getPublicMenu();

  // Select up to 6 active, available products from the real menu without inventing items
  const availableItems: FeaturedMenuCarouselItem[] = menu.categories
    .flatMap((category) =>
      category.products
        .filter((product) => product.isAvailable)
        .map((product) => {
          const resolvedImage = resolveFeaturedProductImage(
            product.id,
            product.name,
            product.imageUrl,
            publicAssetExists,
          );

          return {
            id: product.id,
            name: product.name,
            description: product.description,
            price: product.price,
            categoryName: category.name,
            imageSrc: resolvedImage.src,
            isLocalImage: resolvedImage.isLocal,
          };
        }),
    )
    .slice(0, FEATURED_MENU_CONFIG.maxItems);

  return (
    <section
      aria-labelledby="featured-menu-heading"
      className="overflow-x-clip border-b border-lc-border bg-lc-bg py-20 sm:py-28"
    >
      {availableItems.length === 0 ? (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-lc-primary">
              {FEATURED_MENU_CONFIG.eyebrow}
            </p>
            <h2
              id="featured-menu-heading"
              className="font-serif text-3xl font-semibold tracking-tight text-lc-text sm:text-4xl lg:text-5xl"
            >
              {FEATURED_MENU_CONFIG.heading}
            </h2>
            <p className="text-base leading-relaxed text-lc-text-secondary sm:text-lg">
              {FEATURED_MENU_CONFIG.description}
            </p>
          </div>

          <div className="mt-10">
            <EmptyState
              title="Menu items coming soon"
              description="Our kitchen menu is currently being updated. Check back shortly or visit the full menu page."
              action={
                <Link
                  href={FEATURED_MENU_CONFIG.ctaHref}
                  className="inline-flex min-h-10 items-center justify-center rounded-full bg-lc-primary px-5 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:bg-lc-primary-hover"
                >
                  {FEATURED_MENU_CONFIG.ctaLabel}
                </Link>
              }
            />
          </div>
        </div>
      ) : (
        <FeaturedMenuCarousel items={availableItems} />
      )}
    </section>
  );
}
