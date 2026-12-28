import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  formatOpeningHourDisplay,
  formatPhoneHref,
  getTikTokHandle,
} from "@/features/business-settings/defaults";
import { getPublicBusinessSettings } from "@/features/business-settings/service";
import { PUBLIC_BUSINESS_CONFIG } from "@/lib/config/public-business";
import { buildPublicPageMetadata } from "@/lib/seo/public-metadata";

export const metadata: Metadata = buildPublicPageMetadata({
  title: "Contact",
  description: `Find ${PUBLIC_BUSINESS_CONFIG.businessName} — location, opening hours, phone, and TikTok.`,
  path: "/contact",
});

const CONTACT_HERO_IMAGE = "/images/brand/little-canada-contact-banner.webp";
const CONTACT_PROMO_IMAGE = "/images/gallery/little-canada-courtyard.webp";

export default async function PublicContactPage() {
  const settings = await getPublicBusinessSettings();
  const formattedAddress = settings.address.trim();
  const directionsUrl = settings.mapsUrl.trim();
  const phoneDisplay = settings.phoneDisplay.trim();
  const phoneHref = formatPhoneHref(phoneDisplay);
  const email = settings.email.trim();
  const tiktokUrl = settings.tiktokUrl.trim();
  const tiktokHandle = getTikTokHandle(tiktokUrl);

  return (
    <div className="bg-lc-bg text-lc-text">
      {/* 1. Top Section: Compact Café Banner Image */}
      <section
        aria-label={`${settings.businessName} Canadian-themed seating area`}
        className="w-full px-4 pt-3 sm:px-6 sm:pt-4 lg:px-8"
      >
        <div className="relative mx-auto h-[185px] w-full max-w-6xl overflow-hidden rounded-2xl border border-lc-border bg-lc-surface-muted sm:h-[210px] lg:h-[245px] lg:rounded-3xl">
          <Image
            src={CONTACT_HERO_IMAGE}
            alt="Toronto and Montréal Canadian maple leaf banner, hanging vines, and woven wall decor inside Little Canada"
            fill
            priority
            unoptimized
            sizes="(max-width: 1152px) 100vw, 1152px"
            className="object-cover object-[center_22%]"
          />
        </div>
      </section>

      {/* 2. Overlapping Business Information Panel */}
      <section
        aria-label="Business information"
        className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 md:-mt-8 lg:-mt-10 lg:px-8"
      >
        <div className="mt-4 overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-md md:mt-0 lg:rounded-3xl">
          <div className="grid grid-cols-1 divide-y divide-lc-border md:grid-cols-3 md:divide-x md:divide-y-0">
            {/* Column 1: Opening Hours */}
            <div className="p-6 sm:p-8">
              <h2 className="text-xs font-semibold uppercase tracking-[0.22em] text-lc-primary">
                Opening Hours
              </h2>
              {settings.isTemporarilyClosed ? (
                <p className="mt-3 rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3 py-2 text-xs font-semibold text-lc-danger">
                  Temporarily Closed
                </p>
              ) : null}
              {settings.openingHours.length > 0 ? (
                <dl className="mt-4 space-y-2 text-sm">
                  {settings.openingHours.map((entry) => (
                    <div
                      key={entry.dayLabel}
                      className="flex items-baseline justify-between gap-3"
                    >
                      <dt className="font-medium text-lc-text">
                        {entry.dayLabel}
                      </dt>
                      <dd
                        className={
                          entry.isClosed
                            ? "shrink-0 font-medium text-lc-danger"
                            : "shrink-0 text-lc-text-secondary"
                        }
                      >
                        {formatOpeningHourDisplay(entry)}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-4 text-sm text-lc-text-secondary">
                  To be announced
                </p>
              )}
            </div>

            {/* Column 2: Get in Touch */}
            <div className="space-y-4 p-6 sm:p-8">
              <h2 className="text-xs font-semibold uppercase tracking-[0.22em] text-lc-primary">
                Get in Touch
              </h2>

              <div className="space-y-3 text-sm">
                {formattedAddress ? (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-lc-text-secondary">
                      Address
                    </p>
                    <p className="mt-1 leading-relaxed text-lc-text">
                      {formattedAddress}
                    </p>
                  </div>
                ) : null}

                {phoneHref && phoneDisplay ? (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-lc-text-secondary">
                      Phone
                    </p>
                    <a
                      href={phoneHref}
                      className="mt-0.5 inline-flex min-h-9 items-center font-medium text-lc-text transition-colors hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      {phoneDisplay}
                    </a>
                  </div>
                ) : null}

                {email ? (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-lc-text-secondary">
                      Email
                    </p>
                    <a
                      href={`mailto:${email}`}
                      className="mt-0.5 inline-flex min-h-9 items-center break-all font-medium text-lc-text transition-colors hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      {email}
                    </a>
                  </div>
                ) : null}

                {tiktokUrl && tiktokHandle ? (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-lc-text-secondary">
                      TikTok
                    </p>
                    <a
                      href={tiktokUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-flex min-h-9 items-center break-all font-medium text-lc-text transition-colors hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      {tiktokHandle}
                    </a>
                  </div>
                ) : null}

                {directionsUrl ? (
                  <div className="pt-1">
                    <a
                      href={directionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-lc-primary transition-colors hover:text-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      Get Directions
                      <span aria-hidden="true">&rarr;</span>
                    </a>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Column 3: Follow Us */}
            <div className="flex flex-col justify-between gap-5 p-6 sm:p-8">
              <div className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.22em] text-lc-primary">
                  Follow Us
                </h2>
                <p className="text-sm leading-relaxed text-lc-text-secondary">
                  Follow {settings.businessName} for updates, dishes, and
                  moments from our café.
                </p>
                {tiktokHandle ? (
                  <p className="text-sm font-semibold text-lc-text">
                    {tiktokHandle}
                  </p>
                ) : null}
              </div>

              {tiktokUrl ? (
                <div>
                  <a
                    href={tiktokUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-lc-primary px-6 py-2.5 text-sm font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:w-auto"
                  >
                    Follow on TikTok
                  </a>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Lower Promotional Section */}
      <section
        aria-labelledby="contact-promo-heading"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8"
      >
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="space-y-6 lg:col-span-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-lc-primary">
                A Little About Us
              </p>
              <h1
                id="contact-promo-heading"
                className="font-serif text-3xl font-semibold tracking-tight text-lc-text sm:text-4xl lg:text-5xl"
              >
                A Taste Worth Coming Back For.
              </h1>
            </div>

            <div aria-hidden="true" className="h-0.5 w-12 bg-lc-primary" />

            <p className="max-w-xl text-base leading-relaxed text-lc-text-secondary sm:text-lg">
              {settings.aboutIntro.trim() ||
                `Discover ${settings.businessName}, explore our menu, and find something delicious to enjoy. Whether you're stopping by for a meal or spending time with friends, we'd love to welcome you.`}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/menu"
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-lc-primary px-7 py-2.5 text-sm font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
              >
                Explore Our Menu
              </Link>
              <Link
                href="/#visit-us"
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-lc-border bg-lc-surface px-7 py-2.5 text-sm font-semibold text-lc-text transition-colors hover:border-lc-primary hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
              >
                Visit Us
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <figure className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-lc-border bg-lc-surface-muted sm:aspect-[5/4] lg:rounded-3xl">
              <Image
                src={CONTACT_PROMO_IMAGE}
                alt="Little Canada Burger and Pizza storefront and outdoor café courtyard"
                fill
                loading="lazy"
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-[center_42%]"
              />
            </figure>
          </div>
        </div>
      </section>
    </div>
  );
}
