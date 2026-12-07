export type GalleryAspectRatio = "landscape" | "square" | "portrait" | "wide";

export interface PublicGalleryItem {
  readonly id: string;
  /** Path relative to `public/`, e.g. `/images/gallery/signature-burger.webp`. */
  readonly src: string;
  readonly alt: string;
  readonly category?: string;
  readonly aspectRatio?: GalleryAspectRatio;
}

/**
 * Project-managed gallery asset manifest.
 * Add curated images under `public/images/gallery/` and register them here
 * when preparing the public gallery in Phase 12.4.
 */
export const PUBLIC_GALLERY_ITEMS: readonly PublicGalleryItem[] = [];
