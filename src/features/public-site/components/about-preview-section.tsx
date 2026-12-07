import Link from "next/link";
import { PUBLIC_BUSINESS_CONFIG } from "@/lib/config/public-business";

export function AboutPreviewSection() {
  return (
    <section
      aria-labelledby="about-preview-heading"
      className="border-b border-lc-border bg-lc-surface py-16 sm:py-24"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-5">
          <div className="relative flex aspect-[4/3] items-end overflow-hidden rounded-2xl border border-lc-border bg-[radial-gradient(circle_at_top_left,rgba(198,40,40,0.18),transparent_55%),linear-gradient(135deg,var(--lc-surface-muted),var(--lc-surface))] p-6 sm:p-8">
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
        </div>

        <div className="space-y-5 lg:col-span-7">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
            About Us
          </p>
          <h2
            id="about-preview-heading"
            className="text-3xl font-bold tracking-tight text-lc-text sm:text-4xl"
          >
            A neighbourhood café built around freshly cooked classics.
          </h2>
          {/* Neutral temporary copy until client-approved story is provided */}
          <p className="max-w-2xl text-base leading-relaxed text-lc-text-secondary sm:text-lg">
            From grilled burgers to stone-baked pizzas and café staples,{" "}
            {PUBLIC_BUSINESS_CONFIG.businessName} focuses on straightforward
            ingredients, consistent preparation, and friendly table service.
            (Placeholder copy — awaiting final client story.)
          </p>
          <div>
            <Link
              href="/about"
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-lc-border bg-lc-bg px-4 py-2 text-sm font-semibold text-lc-text transition-colors hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
            >
              Learn More About {PUBLIC_BUSINESS_CONFIG.businessName}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
