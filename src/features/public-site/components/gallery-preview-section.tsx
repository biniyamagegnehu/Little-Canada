import Image from "next/image";
import Link from "next/link";
import { PUBLIC_GALLERY_ITEMS } from "@/lib/config/public-gallery";

const MAX_PREVIEW_ITEMS = 4;

export function GalleryPreviewSection() {
  const previewItems = PUBLIC_GALLERY_ITEMS.slice(0, MAX_PREVIEW_ITEMS);

  return (
    <section
      aria-labelledby="gallery-preview-heading"
      className="border-b border-lc-border bg-lc-bg py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
              Atmosphere &amp; Plates
            </p>
            <h2
              id="gallery-preview-heading"
              className="text-3xl font-bold tracking-tight text-lc-text sm:text-4xl"
            >
              Gallery
            </h2>
          </div>

          <Link
            href="/gallery"
            className="inline-flex min-h-10 items-center justify-center self-start rounded-lg border border-lc-border bg-lc-surface px-4 py-2 text-sm font-semibold text-lc-text transition-colors hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:self-auto"
          >
            View Gallery
          </Link>
        </div>

        {previewItems.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-lc-border bg-lc-surface p-8 text-center sm:p-12">
            <p className="text-base font-semibold text-lc-text">
              Gallery photos coming soon
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-lc-text-secondary">
              Curated food and café photography will appear here once added to
              our gallery collection.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {previewItems.map((item) => (
              <figure
                key={item.id}
                className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-lc-border bg-lc-surface-muted"
              >
                <Image
                  src={item.src}
                  alt={item.alt}
                  fill
                  loading="lazy"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover"
                />
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
