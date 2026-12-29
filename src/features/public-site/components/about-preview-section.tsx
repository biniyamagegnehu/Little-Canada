import Image from "next/image";
import Link from "next/link";
import { PUBLIC_BUSINESS_CONFIG } from "@/lib/config/public-business";

export const ABOUT_PREVIEW_IMAGES = {
  counter: "/images/gallery/cafe-interior-counter.webp",
  patio: "/images/about/little-canada-patio.webp",
  pizza: "/images/about/little-canada-pizza-table.webp",
} as const;

interface AboutPhotoCardProps {
  src: string;
  alt: string;
  title: string;
  subtitle: string;
  sizes: string;
  aspectClass: string;
  objectPositionClass?: string;
}

function AboutPhotoCard({
  src,
  alt,
  title,
  subtitle,
  sizes,
  aspectClass,
  objectPositionClass = "object-center",
}: AboutPhotoCardProps) {
  return (
    <figure
      className={`group relative w-full overflow-hidden rounded-2xl bg-lc-surface-muted ${aspectClass}`}
    >
      <Image
        src={src}
        alt={alt}
        fill
        loading="lazy"
        sizes={sizes}
        className={`object-cover ${objectPositionClass} transition-transform duration-500 ease-out md:group-hover:scale-[1.05] motion-reduce:transition-none motion-reduce:md:group-hover:scale-100`}
      />
      {/* Soft dark scrim + caption revealed on hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:transition-none"
      />
      <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-2 p-3.5 opacity-0 transition-all duration-300 ease-out group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:translate-y-0 motion-reduce:transition-none sm:p-4">
        <span
          aria-hidden="true"
          className="mb-1.5 block h-0.5 w-6 bg-lc-primary"
        />
        <p className="text-xs font-semibold tracking-wide text-white sm:text-sm">
          {title}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-200">{subtitle}</p>
      </figcaption>
    </figure>
  );
}

export function AboutPreviewSection() {
  const configuredDescription = PUBLIC_BUSINESS_CONFIG.shortDescription.trim();

  return (
    <section
      aria-labelledby="about-preview-heading"
      className="border-b border-lc-border bg-lc-surface py-20 sm:py-28"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-8">
        {/* Text column (preserved copy, CTA, and hierarchy) */}
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-lc-primary">
              About Little Canada
            </p>
            <h2
              id="about-preview-heading"
              className="font-serif text-3xl font-semibold tracking-tight text-lc-text sm:text-4xl lg:text-5xl"
            >
              More Than Just a Place to Eat.
            </h2>
          </div>

          <div aria-hidden="true" className="h-0.5 w-12 bg-lc-primary" />

          {/* Temporary draft copy — replace via PUBLIC_BUSINESS_CONFIG.shortDescription when client provides official story */}
          <p className="max-w-xl text-base leading-relaxed text-lc-text-secondary sm:text-lg">
            {configuredDescription ||
              "Little Canada is a place to enjoy burgers, pizza and time together. With a welcoming café environment and its own Canadian-inspired identity, we look forward to welcoming you."}
          </p>

          <div className="pt-1">
            <Link
              href="/about"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-lc-primary transition-colors hover:text-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lc-primary motion-reduce:transition-none"
            >
              Discover Our Story
              <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
        </div>

        {/* Three-image portrait composition sized to each photo's native aspect ratio */}
        <div className="lg:col-span-7">
          {/* Mobile (< 640px): dominant counter photo above two equal 3:4 supporting photos */}
          <div className="mx-auto flex w-full max-w-[382px] flex-col gap-3 sm:hidden">
            <AboutPhotoCard
              src={ABOUT_PREVIEW_IMAGES.counter}
              alt="Little Canada café interior with red-brick counter, staff, white table, and red leather booths"
              title="Inside the Café"
              subtitle="Counter & dining space"
              sizes="382px"
              aspectClass="aspect-[3/4]"
            />
            <div className="grid grid-cols-2 gap-3">
              <AboutPhotoCard
                src={ABOUT_PREVIEW_IMAGES.patio}
                alt="Little Canada sunlit outdoor patio with Canadian city banners, booths, and chairs"
                title="Outdoor Patio"
                subtitle="Canadian-themed seating"
                sizes="185px"
                aspectClass="aspect-[3/4]"
                objectPositionClass="object-[center_42%]"
              />
              <AboutPhotoCard
                src={ABOUT_PREVIEW_IMAGES.pizza}
                alt="Freshly served pizza on a wooden board with a slice on a white plate at Little Canada"
                title="From the Kitchen"
                subtitle="Served to your table"
                sizes="185px"
                aspectClass="aspect-[3/4]"
              />
            </div>
          </div>

          {/* Tablet & Desktop (>= 640px): staggered 3-portrait editorial trio preserving native ratios */}
          <div className="mx-auto hidden w-full max-w-[640px] grid-cols-[0.82fr_1.28fr_0.88fr] items-center gap-3.5 sm:grid lg:ml-auto lg:mr-0 lg:gap-4">
            {/* Left supporting photo: 287x510 (0.563 ~ 9:16) */}
            <AboutPhotoCard
              src={ABOUT_PREVIEW_IMAGES.patio}
              alt="Little Canada sunlit outdoor patio with Canadian city banners, booths, and chairs"
              title="Outdoor Patio"
              subtitle="Canadian-themed seating"
              sizes="(max-width: 1024px) 26vw, 180px"
              aspectClass="aspect-[9/16]"
            />

            {/* Dominant center photo: 382x510 (0.749 ~ 3:4) */}
            <AboutPhotoCard
              src={ABOUT_PREVIEW_IMAGES.counter}
              alt="Little Canada café interior with red-brick counter, staff, white table, and red leather booths"
              title="Inside the Café"
              subtitle="Counter & dining space"
              sizes="(max-width: 1024px) 40vw, 275px"
              aspectClass="aspect-[3/4]"
            />

            {/* Right supporting photo: 382x510 (0.749 ~ 3:4) */}
            <AboutPhotoCard
              src={ABOUT_PREVIEW_IMAGES.pizza}
              alt="Freshly served pizza on a wooden board with a slice on a white plate at Little Canada"
              title="From the Kitchen"
              subtitle="Served to your table"
              sizes="(max-width: 1024px) 28vw, 190px"
              aspectClass="aspect-[3/4]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
