import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";

export const CACHE_TAGS = {
  PUBLIC_BUSINESS_SETTINGS: "public-business-settings",
  PUBLIC_MENU: "public-menu",
} as const;

export const PUBLIC_SETTINGS_REVALIDATE_PATHS = [
  "/",
  "/menu",
  "/about",
  "/gallery",
  "/contact",
] as const;

export const PUBLIC_MENU_REVALIDATE_PATHS = ["/", "/menu"] as const;

/**
 * Invalidates the cached public business settings immediately (`expire: 0`)
 * so admin updates are reflected on the next public request.
 * Safe when invoked outside the Next.js runtime (e.g. `node:test`).
 */
export function invalidatePublicBusinessSettingsCache(): void {
  try {
    revalidateTag(CACHE_TAGS.PUBLIC_BUSINESS_SETTINGS, { expire: 0 });
    for (const path of PUBLIC_SETTINGS_REVALIDATE_PATHS) {
      revalidatePath(path);
    }
  } catch {
    // No Next.js static generation/cache store outside Next runtime (e.g. node:test)
  }
}

/**
 * Invalidates the cached public menu immediately (`expire: 0`) after any
 * successful category or product mutation.
 * Safe when invoked outside the Next.js runtime (e.g. `node:test`).
 */
export function invalidatePublicMenuCache(): void {
  try {
    revalidateTag(CACHE_TAGS.PUBLIC_MENU, { expire: 0 });
    for (const path of PUBLIC_MENU_REVALIDATE_PATHS) {
      revalidatePath(path);
    }
  } catch {
    // No Next.js static generation/cache store outside Next runtime (e.g. node:test)
  }
}
