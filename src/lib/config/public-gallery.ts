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
 * Project-managed gallery asset manifest used by both `/gallery` and
 * the homepage gallery preview section.
 */
export const PUBLIC_GALLERY_ITEMS: readonly PublicGalleryItem[] = [
  {
    id: "courtyard-storefront",
    src: "/images/gallery/little-canada-courtyard.webp",
    alt: "Little Canada Burger and Pizza storefront and outdoor courtyard with red-and-white tablecloths under a blue sky",
    category: "Atmosphere",
    aspectRatio: "portrait",
  },
  {
    id: "double-burger-bites",
    src: "/images/gallery/double-burger-bites.webp",
    alt: "Sliced double burger served with skewered fried potato bites on a white plate",
    category: "Burgers",
    aspectRatio: "portrait",
  },
  {
    id: "supreme-pizza-closeup",
    src: "/images/gallery/supreme-pizza-closeup.webp",
    alt: "Close-up of a freshly baked pizza topped with olives, peppers, tomatoes, and melted cheese on a wooden board",
    category: "Pizza",
    aspectRatio: "portrait",
  },
  {
    id: "ice-cream-sundae",
    src: "/images/gallery/ice-cream-sundae.webp",
    alt: "Scooped ice cream sundae topped with chocolate and sprinkles on a red heart plate with a mini umbrella",
    category: "Desserts",
    aspectRatio: "portrait",
  },
  {
    id: "toronto-montreal-wall",
    src: "/images/gallery/toronto-montreal-wall.webp",
    alt: "Toronto and Montréal city banner above decorative woven wall art and seating at Little Canada",
    category: "Atmosphere",
    aspectRatio: "portrait",
  },
  {
    id: "pizza-platter-sauces",
    src: "/images/gallery/pizza-platter-sauces.webp",
    alt: "Fresh pizza on a wooden board served alongside slices on white plates and dipping sauces",
    category: "Pizza",
    aspectRatio: "portrait",
  },
  {
    id: "flag-entrance",
    src: "/images/gallery/little-canada-flag-entrance.webp",
    alt: "Red Little Canada Burger and Pizza flag and signage outside the café entrance",
    category: "Exterior",
    aspectRatio: "portrait",
  },
  {
    id: "cafe-interior-counter",
    src: "/images/gallery/cafe-interior-counter.webp",
    alt: "Little Canada café interior with red-brick counter, staff, white table, and red leather booths",
    category: "Interior",
    aspectRatio: "portrait",
  },
];
