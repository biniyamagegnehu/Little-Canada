import Link from "next/link";
import { PUBLIC_BUSINESS_CONFIG } from "@/lib/config/public-business";

export function WelcomeSection() {
  const description = PUBLIC_BUSINESS_CONFIG.shortDescription.trim();

  return (
    <section
      aria-labelledby="welcome-heading"
      className="border-b border-lc-border bg-lc-surface py-16 sm:py-24"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="space-y-5 lg:col-span-7">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
            Welcome to {PUBLIC_BUSINESS_CONFIG.businessName}
          </p>
          <h2
            id="welcome-heading"
            className="text-3xl font-bold tracking-tight text-lc-text sm:text-4xl"
          >
            Bold flavours, warm hospitality, and everyday café comfort.
          </h2>
          {/* Uses client-approved description when configured, otherwise neutral temporary copy */}
          <p className="max-w-2xl text-base leading-relaxed text-lc-text-secondary sm:text-lg">
            {description ||
              "At Little Canada, our kitchen brings together handcrafted burgers, stone-baked pizzas, and café favourites in a relaxed dining space. (Placeholder introduction — awaiting final client copy.)"}
          </p>
          <div className="pt-1">
            <Link
              href="/about"
              className="inline-flex items-center gap-2 text-sm font-semibold text-lc-primary transition-colors hover:text-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lc-primary"
            >
              Read our story
              <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="relative overflow-hidden rounded-2xl border border-lc-border bg-lc-surface-muted p-8">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1.5 bg-lc-primary"
            />
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lc-text-secondary">
              {PUBLIC_BUSINESS_CONFIG.tagline}
            </p>
            <p className="mt-3 text-xl font-semibold text-lc-text">
              Made to order at your table
            </p>
            <p className="mt-2 text-sm leading-relaxed text-lc-text-secondary">
              Browse our full menu online anytime, or scan the QR code at your
              table when dining in to send your order straight to our kitchen.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
