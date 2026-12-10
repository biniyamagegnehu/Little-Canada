import Image from "next/image";
import Link from "next/link";
import { PUBLIC_BUSINESS_CONFIG } from "@/lib/config/public-business";

export const WELCOME_IMAGE_PATHS = {
  exterior: "/images/brand/little-canada-exterior.webp",
  seating: "/images/brand/little-canada-seating.webp",
  interior: "/images/brand/little-canada-interior.webp",
} as const;

export interface WelcomeImageAvailability {
  exterior?: boolean;
  seating?: boolean;
  interior?: boolean;
}

interface WelcomeSectionProps {
  imageAvailability?: WelcomeImageAvailability;
}

interface PhotoTileProps {
  src: string;
  alt: string;
  caption: string;
  available: boolean;
  sizes: string;
  objectPositionClass?: string;
  aspectClass?: string;
}

function EditorialPhotoTile({
  src,
  alt,
  caption,
  available,
  sizes,
  objectPositionClass = "object-center",
  aspectClass = "aspect-[3/4]",
}: PhotoTileProps) {
  return (
    <figure
      className={`group relative w-full overflow-hidden rounded-2xl border border-lc-border bg-lc-surface-muted ${aspectClass}`}
    >
      {available ? (
        <>
          <Image
            src={src}
            alt={alt}
            fill
            loading="lazy"
            sizes={sizes}
            className={`object-cover ${objectPositionClass} transition-transform duration-500 ease-out md:group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:md:group-hover:scale-100`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/75 via-black/30 to-transparent"
          />
          <figcaption className="absolute inset-x-0 bottom-0 px-4 py-3 text-xs font-medium tracking-wide text-white/95 sm:text-sm">
            {caption}
          </figcaption>
        </>
      ) : (
        <div className="flex h-full w-full flex-col justify-between p-4 sm:p-5">
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-6 rounded-full bg-lc-primary"
          />
          <div className="space-y-1">
            <figcaption className="text-xs font-semibold tracking-wide text-lc-text sm:text-sm">
              {caption}
            </figcaption>
            <p className="break-all text-[11px] text-lc-text-secondary">
              public{src}
            </p>
          </div>
        </div>
      )}
    </figure>
  );
}

export function WelcomeSection({ imageAvailability }: WelcomeSectionProps) {
  const configuredDescription = PUBLIC_BUSINESS_CONFIG.shortDescription.trim();

  return (
    <section
      aria-labelledby="welcome-heading"
      className="border-b border-lc-border bg-lc-surface py-20 sm:py-28"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-8">
        {/* Left Column: Editorial Storytelling */}
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-lc-primary">
              Little Canada
            </p>
            <h2
              id="welcome-heading"
              className="font-serif text-3xl font-semibold tracking-tight text-lc-text sm:text-4xl lg:text-5xl"
            >
              What is Little Canada?
            </h2>
            <p className="text-base font-medium text-lc-text sm:text-lg">
              A place for great food and good moments.
            </p>
          </div>

          <div aria-hidden="true" className="h-0.5 w-12 bg-lc-primary" />

          {/* Temporary draft copy — replace with client-approved story in public-business.ts when ready */}
          <div className="space-y-4 text-base leading-relaxed text-lc-text-secondary">
            <p>
              {configuredDescription ||
                "Little Canada is a welcoming burger and pizza café where people can enjoy good food and spend time together."}
            </p>
            <p>
              From our outdoor seating to the details that make our café unique,
              we look forward to welcoming you to Little Canada.
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/about"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-lc-primary px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary motion-reduce:transition-none"
            >
              Discover Our Story
            </Link>
          </div>
        </div>

        {/* Right Column: Asymmetric Three-Image Portrait Composition */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:gap-4 lg:col-span-7">
          {/* Dominant Large Portrait Image */}
          <div className="sm:col-span-7">
            <EditorialPhotoTile
              src={WELCOME_IMAGE_PATHS.exterior}
              alt="Little Canada Burger and Pizza storefront sign, Canadian flags, and outdoor café entrance"
              caption="Welcome to Little Canada"
              available={Boolean(imageAvailability?.exterior)}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 58vw, 34vw"
              objectPositionClass="object-top"
              aspectClass="aspect-[3/4] sm:h-full"
            />
          </div>

          {/* Two Smaller Portrait Images (side-by-side on mobile, stacked vertically on sm+) */}
          <div className="grid grid-cols-2 gap-3 sm:col-span-5 sm:grid-cols-1 sm:gap-4">
            <EditorialPhotoTile
              src={WELCOME_IMAGE_PATHS.seating}
              alt="Little Canada outdoor café seating with booths, tables, and Canadian decorations"
              caption="A place to gather"
              available={Boolean(imageAvailability?.seating)}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 42vw, 24vw"
              objectPositionClass="object-center"
              aspectClass="aspect-[3/4]"
            />
            <EditorialPhotoTile
              src={WELCOME_IMAGE_PATHS.interior}
              alt="Little Canada decorative café wall, seating, and serving area"
              caption="The Little Canada atmosphere"
              available={Boolean(imageAvailability?.interior)}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 42vw, 24vw"
              objectPositionClass="object-center"
              aspectClass="aspect-[3/4]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
