import Link from "next/link";
import {
  getPhoneHref,
  getWhatsAppChatUrl,
  PUBLIC_BUSINESS_CONFIG,
} from "@/lib/config/public-business";

export function ContactHoursSection() {
  const { address, phone, openingHours } = PUBLIC_BUSINESS_CONFIG;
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
  const whatsAppUrl = getWhatsAppChatUrl(PUBLIC_BUSINESS_CONFIG);

  const hasAddress = formattedAddress.length > 0;
  const hasHours = openingHours.length > 0;
  const hasPhone = Boolean(phoneHref && phone.display.trim());
  const hasWhatsApp = Boolean(whatsAppUrl);
  const hasAnyDetails = hasAddress || hasHours || hasPhone || hasWhatsApp;

  return (
    <section
      aria-labelledby="contact-hours-heading"
      className="bg-lc-surface py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
              Visit Us
            </p>
            <h2
              id="contact-hours-heading"
              className="text-3xl font-bold tracking-tight text-lc-text sm:text-4xl"
            >
              Location, Hours &amp; Contact
            </h2>
          </div>

          <Link
            href="/contact"
            className="inline-flex min-h-10 items-center justify-center self-start rounded-lg border border-lc-border bg-lc-bg px-4 py-2 text-sm font-semibold text-lc-text transition-colors hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:self-auto"
          >
            Contact Page
          </Link>
        </div>

        {hasAnyDetails ? (
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {hasAddress ? (
              <div className="rounded-2xl border border-lc-border bg-lc-bg p-6">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-lc-text-secondary">
                  Location
                </h3>
                <p className="mt-3 text-base leading-relaxed text-lc-text">
                  {formattedAddress}
                </p>
                {mapsUrl ? (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-lc-primary hover:text-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                  >
                    Open in Google Maps &rarr;
                  </a>
                ) : null}
              </div>
            ) : null}

            {hasHours ? (
              <div className="rounded-2xl border border-lc-border bg-lc-bg p-6">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-lc-text-secondary">
                  Opening Hours
                </h3>
                <dl className="mt-3 space-y-2 text-sm">
                  {openingHours.map((entry) => (
                    <div
                      key={entry.dayLabel}
                      className="flex items-center justify-between gap-4"
                    >
                      <dt className="font-medium text-lc-text">
                        {entry.dayLabel}
                      </dt>
                      <dd className="text-lc-text-secondary">{entry.hours}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}

            {hasPhone || hasWhatsApp ? (
              <div className="rounded-2xl border border-lc-border bg-lc-bg p-6">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-lc-text-secondary">
                  Get in Touch
                </h3>
                <div className="mt-4 space-y-3">
                  {hasPhone && phoneHref ? (
                    <a
                      href={phoneHref}
                      className="block text-base font-semibold text-lc-text hover:text-lc-primary"
                    >
                      {phone.display}
                    </a>
                  ) : null}
                  {hasWhatsApp && whatsAppUrl ? (
                    <a
                      href={whatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center justify-center rounded-lg bg-lc-primary px-5 py-2.5 text-sm font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      Chat on WhatsApp
                    </a>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl border border-lc-border bg-lc-bg p-6 sm:flex-row sm:items-center sm:p-8">
            <div className="space-y-1">
              <p className="text-base font-semibold text-lc-text">
                Visit &amp; Inquiry Information
              </p>
              <p className="text-sm text-lc-text-secondary">
                Official address, opening hours, and direct contact details will
                be published here once confirmed.
              </p>
            </div>
            <Link
              href="/contact"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-lc-primary px-5 py-2.5 text-sm font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
            >
              View Contact Details
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
