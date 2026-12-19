import Image from "next/image";
import Link from "next/link";
import { PUBLIC_GALLERY_ITEMS } from "@/lib/config/public-gallery";

function findGalleryItem(id: string) {
  return PUBLIC_GALLERY_ITEMS.find((item) => item.id === id) ?? null;
}

interface GalleryTileProps {
  id: string;
  aspectClass: string;
  sizes: string;
  objectPositionClass?: string;
}

function GalleryTile({
  id,
  aspectClass,
  sizes,
  objectPositionClass = "object-center",
}: GalleryTileProps) {
  const item = findGalleryItem(id);
  if (!item) return null;

  return (
    <figure
      className={`group relative w-full overflow-hidden rounded-2xl bg-lc-surface-muted ${aspectClass}`}
    >
      <Image
        src={item.src}
        alt={item.alt}
        fill
        loading="lazy"
        sizes={sizes}
        className={`object-cover ${objectPositionClass} transition-transform duration-500 ease-out md:group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:md:group-hover:scale-100`}
      />
    </figure>
  );
}

const PREVIEW_IDS = [
  "courtyard-storefront",
  "double-burger-bites",
  "supreme-pizza-closeup",
  "ice-cream-sundae",
  "toronto-montreal-wall",
  "pizza-platter-sauces",
] as const;

export function GalleryPreviewSection() {
  const previewItems = PREVIEW_IDS.map(findGalleryItem).filter(
    (item): item is NonNullable<typeof item> => item !== null,
  );

  return (
    <section
      aria-labelledby="gallery-preview-heading"
      className="overflow-x-clip border-b border-lc-border bg-lc-bg py-20 sm:py-28"
    >
      {/* Editorial Section Header */}
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-end md:justify-between lg:px-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-lc-primary">
            Our Gallery
          </p>
          <h2
            id="gallery-preview-heading"
            className="font-serif text-3xl font-semibold tracking-tight text-lc-text sm:text-4xl lg:text-5xl"
          >
            A Glimpse of Little Canada
          </h2>
          <p className="text-base leading-relaxed text-lc-text-secondary sm:text-lg">
            Take a look around and discover the food, atmosphere, and little
            moments that make Little Canada special.
          </p>
        </div>

        <Link
          href="/gallery"
          className="inline-flex min-h-11 shrink-0 items-center justify-center self-start rounded-full bg-lc-primary px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-white shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary motion-reduce:transition-none md:self-auto"
        >
          View Full Gallery
        </Link>
      </div>

      {previewItems.length === 0 ? (
        <div className="mx-auto mt-12 max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-dashed border-lc-border bg-lc-surface p-8 text-center sm:p-12">
            <p className="text-base font-semibold text-lc-text">
              Gallery photos coming soon
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-lc-text-secondary">
              Curated food and café photography will appear here once added to
              our gallery collection.
            </p>
          </div>
        </div>
      ) : (
        <div className="mx-auto mt-12 max-w-6xl">
          {/* Mobile (< 640px): smooth horizontal swipe gallery with next-image peek */}
          <div
            role="region"
            aria-label="Little Canada photo gallery preview"
            tabIndex={0}
            className="flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {previewItems.map((item) => (
              <figure
                key={item.id}
                className="relative aspect-[3/4] w-[72vw] max-w-[280px] shrink-0 snap-start overflow-hidden rounded-2xl bg-lc-surface-muted"
              >
                <Image
                  src={item.src}
                  alt={item.alt}
                  fill
                  loading="lazy"
                  sizes="72vw"
                  className="object-cover object-center"
                />
              </figure>
            ))}
          </div>

          {/* Tablet (640px–1023px): balanced 3-column portrait composition */}
          <div className="hidden grid-cols-3 gap-4 px-6 sm:grid lg:hidden">
            {previewItems.map((item) => (
              <GalleryTile
                key={item.id}
                id={item.id}
                aspectClass="aspect-[3/4]"
                sizes="30vw"
              />
            ))}
          </div>

          {/* Desktop (>= 1024px): asymmetric 4-column editorial mosaic preserving native ratios */}
          <div className="hidden grid-cols-[1.35fr_1fr_1fr_0.78fr] items-center gap-4 px-8 lg:grid">
            {/* Dominant storefront portrait: 382×510 (0.749 ~ 3:4) */}
            <GalleryTile
              id="courtyard-storefront"
              aspectClass="aspect-[3/4]"
              sizes="340px"
              objectPositionClass="object-[center_40%]"
            />

            {/* Column 2: Burger + Dessert stack (both 3:4) */}
            <div className="flex flex-col gap-4">
              <GalleryTile
                id="double-burger-bites"
                aspectClass="aspect-[3/4]"
                sizes="255px"
              />
              <GalleryTile
                id="ice-cream-sundae"
                aspectClass="aspect-[3/4]"
                sizes="255px"
              />
            </div>

            {/* Column 3: Supreme Pizza (440×510 ~ 6:7) + Toronto/Montréal wall (3:4) */}
            <div className="flex flex-col gap-4">
              <GalleryTile
                id="supreme-pizza-closeup"
                aspectClass="aspect-[6/7]"
                sizes="255px"
              />
              <GalleryTile
                id="toronto-montreal-wall"
                aspectClass="aspect-[3/4]"
                sizes="255px"
              />
            </div>

            {/* Column 4: Tall pizza platter photo (287×510 ~ 9:16) */}
            <GalleryTile
              id="pizza-platter-sauces"
              aspectClass="aspect-[9/16]"
              sizes="195px"
            />
          </div>
        </div>
      )}
    </section>
  );
}
