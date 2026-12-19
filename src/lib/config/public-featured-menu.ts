export interface FeaturedMenuConfig {
  readonly eyebrow: string;
  readonly heading: string;
  readonly description: string;
  readonly ctaLabel: string;
  readonly ctaHref: string;
  readonly maxItems: number;
}

export const FEATURED_MENU_CONFIG: FeaturedMenuConfig = {
  eyebrow: "Little Canada · Our Menu",
  heading: "The Little Canada Favorites",
  description:
    "Discover something delicious. Explore our selection of burgers, pizzas and more.",
  ctaLabel: "Explore Full Menu",
  ctaHref: "/menu",
  maxItems: 6,
};

/**
 * Optional project-managed local photo overrides for featured homepage products.
 *
 * Keys may be either:
 * - the exact product `id` from PostgreSQL, or
 * - the exact product `name` in lowercase (e.g. "classic burger").
 *
 * Values must be paths under `public/`, e.g. `/images/featured/classic-burger.webp`.
 * When an override file exists on disk, it is preferred over `product.imageUrl`.
 * Otherwise the existing database `product.imageUrl` is used automatically.
 */
export const FEATURED_PRODUCT_IMAGE_OVERRIDES: Readonly<
  Record<string, string>
> = {};

export interface ResolvedFeaturedImage {
  readonly src: string | null;
  readonly isLocal: boolean;
}

/**
 * Resolves the image for a featured product:
 * 1. Valid local override mapped by `productId` or lowercase `productName` (if file exists).
 * 2. Existing database `fallbackImageUrl` (local `/uploads/...` or external `https://...`).
 * 3. `null` when no image is available.
 */
export function resolveFeaturedProductImage(
  productId: string,
  productName: string,
  fallbackImageUrl: string | null,
  localAssetExists: (publicPath: string) => boolean,
): ResolvedFeaturedImage {
  const overridePath =
    FEATURED_PRODUCT_IMAGE_OVERRIDES[productId] ??
    FEATURED_PRODUCT_IMAGE_OVERRIDES[productName.trim().toLowerCase()];

  if (overridePath && overridePath.startsWith("/") && localAssetExists(overridePath)) {
    return { src: overridePath, isLocal: true };
  }

  const fallback = fallbackImageUrl?.trim() ?? "";
  if (!fallback) {
    return { src: null, isLocal: false };
  }

  const isLocal = fallback.startsWith("/") && !fallback.startsWith("//");
  if (isLocal && !localAssetExists(fallback)) {
    return { src: null, isLocal: false };
  }

  return { src: fallback, isLocal };
}
