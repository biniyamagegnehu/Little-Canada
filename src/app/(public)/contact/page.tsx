import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import {
  getConfiguredSocialLinks,
  getPhoneHref,
  getWhatsAppChatUrl,
  PUBLIC_BUSINESS_CONFIG,
} from "@/lib/config/public-business";
import { buildPublicPageMetadata } from "@/lib/seo/public-metadata";

export const metadata: Metadata = buildPublicPageMetadata({
  title: "Contact",
  description: `Location, opening hours, phone, WhatsApp, and social links for ${PUBLIC_BUSINESS_CONFIG.businessName}.`,
  path: "/contact",
});

export default function PublicContactPage() {
  const { businessName, address, phone, openingHours } = PUBLIC_BUSINESS_CONFIG;

  const formattedAddress = [
    address.street.trim(),
    address.city.trim(),
    address.postalCode.trim(),
    address.country.trim(),
  ]
    .filter(Boolean)
    .join(", ");

  const mapsUrl = address.mapsUrl.trim();
  const phoneHref = getPhoneHref(PUBLIC_BUSINESS_CONFIG);
  const phoneDisplay = phone.display.trim();
  const whatsAppUrl = getWhatsAppChatUrl(PUBLIC_BUSINESS_CONFIG);
  const socialLinks = getConfiguredSocialLinks(PUBLIC_BUSINESS_CONFIG);

  const hasAddress = formattedAddress.length > 0;
  const hasPhone = Boolean(phoneHref && phoneDisplay);
  const hasWhatsApp = Boolean(whatsAppUrl);
  const hasHours = openingHours.length > 0;
  const hasSocial = socialLinks.length > 0;
  const hasAnyInfo =
    hasAddress || hasPhone || hasWhatsApp || hasHours || hasSocial || Boolean(mapsUrl);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <header className="mb-10 max-w-2xl space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
          Get in Touch
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-lc-text sm:text-4xl">
          Contact &amp; Location
        </h1>
        <p className="text-base leading-relaxed text-lc-text-secondary">
          Find {businessName} opening hours, location details, and direct ways
          to reach our team.
        </p>
      </header>

      {!hasAnyInfo ? (
        <EmptyState
          title="Contact details coming soon"
          description="Official address, phone number, WhatsApp contact, opening hours, and social links will appear here once confirmed."
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {hasAddress || mapsUrl ? (
            <section
              aria-labelledby="contact-address-heading"
              className="rounded-2xl border border-lc-border bg-lc-surface p-6"
            >
              <h2
                id="contact-address-heading"
                className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary"
              >
                Address &amp; Map
              </h2>
              {hasAddress ? (
                <p className="mt-3 text-base leading-relaxed text-lc-text">
                  {formattedAddress}
                </p>
              ) : null}
              {mapsUrl ? (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg border border-lc-border bg-lc-bg px-4 py-2 text-sm font-semibold text-lc-primary transition-colors hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                >
                  Open in Google Maps
                </a>
              ) : null}
            </section>
          ) : null}

          {hasPhone || hasWhatsApp ? (
            <section
              aria-labelledby="contact-direct-heading"
              className="rounded-2xl border border-lc-border bg-lc-surface p-6"
            >
              <h2
                id="contact-direct-heading"
                className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary"
              >
                Direct Contact
              </h2>
              <div className="mt-4 space-y-4">
                {hasPhone && phoneHref ? (
                  <div>
                    <p className="text-xs font-medium text-lc-text-secondary">
                      Phone
                    </p>
                    <a
                      href={phoneHref}
                      className="mt-1 inline-flex min-h-10 items-center text-base font-semibold text-lc-text transition-colors hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      {phoneDisplay}
                    </a>
                  </div>
                ) : null}

                {hasWhatsApp && whatsAppUrl ? (
                  <div>
                    <a
                      href={whatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center justify-center rounded-lg bg-lc-primary px-5 py-2.5 text-sm font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      Chat on WhatsApp
                    </a>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {hasHours ? (
            <section
              aria-labelledby="contact-hours-heading"
              className="rounded-2xl border border-lc-border bg-lc-surface p-6"
            >
              <h2
                id="contact-hours-heading"
                className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary"
              >
                Opening Hours
              </h2>
              <dl className="mt-3 space-y-2.5 text-sm">
                {openingHours.map((entry) => (
                  <div
                    key={entry.dayLabel}
                    className="flex items-center justify-between gap-4 border-b border-lc-border/60 pb-2 last:border-b-0 last:pb-0"
                  >
                    <dt className="font-medium text-lc-text">
                      {entry.dayLabel}
                    </dt>
                    <dd className="text-lc-text-secondary">{entry.hours}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {hasSocial ? (
            <section
              aria-labelledby="contact-social-heading"
              className="rounded-2xl border border-lc-border bg-lc-surface p-6"
            >
              <h2
                id="contact-social-heading"
                className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary"
              >
                Social Media
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                {socialLinks.map((social) => (
                  <li key={social.key}>
                    <a
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 items-center font-medium text-lc-text transition-colors hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      {social.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
