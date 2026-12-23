import { GoogleMapEmbed } from "@/features/public-site/components/google-map-embed";
import {
  getDirectionsUrl,
  getFormattedAddress,
  getMapEmbedUrl,
  getPhoneHref,
  PUBLIC_BUSINESS_CONFIG,
} from "@/lib/config/public-business";

function getTikTokHandle(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/tiktok\.com\/@([^/?#]+)/i);
  return match?.[1] ? `@${match[1]}` : trimmed;
}

export function ContactHoursSection() {
  const { businessName, phone, social, openingHours } = PUBLIC_BUSINESS_CONFIG;
  const formattedAddress = getFormattedAddress(PUBLIC_BUSINESS_CONFIG);
  const directionsUrl = getDirectionsUrl(PUBLIC_BUSINESS_CONFIG);
  const mapEmbedUrl = getMapEmbedUrl(PUBLIC_BUSINESS_CONFIG);
  const phoneHref = getPhoneHref(PUBLIC_BUSINESS_CONFIG);
  const phoneDisplay = phone.display.trim();
  const tiktokUrl = social.tiktok.trim();
  const tiktokHandle = getTikTokHandle(tiktokUrl);

  return (
    <section
      id="visit-us"
      aria-labelledby="contact-hours-heading"
      className="bg-lc-bg py-14 sm:py-24 lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-sm sm:rounded-3xl">
          <div className="grid grid-cols-1 lg:grid-cols-[55%_45%]">
            {/* LEFT COLUMN (~55%): Business Information */}
            <div className="flex flex-col justify-between p-5 sm:p-10 lg:p-14 xl:p-16">
              <div className="space-y-6 sm:space-y-8">
                {/* 1. Eyebrow, Heading & Introduction */}
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-lc-primary">
                    Visit Us
                  </p>
                  <h2
                    id="contact-hours-heading"
                    className="font-serif text-3xl font-semibold tracking-tight text-lc-text sm:text-4xl lg:text-5xl"
                  >
                    Pull up a chair.
                  </h2>
                  <p className="max-w-lg text-base leading-relaxed text-lc-text-secondary">
                    Walk-ins are always welcome. Come enjoy your favourites at{" "}
                    {businessName}.
                  </p>
                </div>

                {/* 2 & 3. Two-Column Information Layout with Subtle Top Separators */}
                <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
                  {/* Left info column: ADDRESS, PHONE, TIKTOK */}
                  <div className="space-y-6">
                    {formattedAddress ? (
                      <div className="border-t border-lc-border pt-4">
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lc-text-secondary">
                          Address
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-lc-text sm:text-base">
                          {formattedAddress}
                        </p>
                      </div>
                    ) : null}

                    {phoneHref && phoneDisplay ? (
                      <div className="border-t border-lc-border pt-4">
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lc-text-secondary">
                          Phone
                        </h3>
                        <a
                          href={phoneHref}
                          className="mt-2 inline-flex min-h-9 items-center text-sm font-medium text-lc-text transition-colors hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:text-base"
                        >
                          {phoneDisplay}
                        </a>
                      </div>
                    ) : null}

                    {tiktokUrl && tiktokHandle ? (
                      <div className="border-t border-lc-border pt-4">
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lc-text-secondary">
                          TikTok
                        </h3>
                        <a
                          href={tiktokUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex min-h-9 items-center break-all text-sm font-medium text-lc-text transition-colors hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:text-base"
                        >
                          {tiktokHandle}
                        </a>
                      </div>
                    ) : null}
                  </div>

                  {/* Right info column: HOURS (all 7 days) */}
                  <div className="border-t border-lc-border pt-4">
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lc-text-secondary">
                      Hours
                    </h3>
                    {openingHours.length > 0 ? (
                      <dl className="mt-2.5 space-y-1.5 text-sm">
                        {openingHours.map((entry) => {
                          const closed =
                            Boolean(entry.isClosed) ||
                            entry.hours.trim().toLowerCase() === "closed";
                          return (
                            <div
                              key={entry.dayLabel}
                              className="flex items-baseline justify-between gap-3"
                            >
                              <dt className="font-medium text-lc-text">
                                {entry.dayLabel}
                              </dt>
                              <dd
                                className={
                                  closed
                                    ? "shrink-0 font-medium text-lc-danger"
                                    : "shrink-0 text-lc-text-secondary"
                                }
                              >
                                {closed ? "Closed" : entry.hours}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    ) : (
                      <p className="mt-2 text-sm text-lc-text-secondary">
                        To be announced
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* 4. Bottom Action Buttons */}
              <div className="mt-7 grid grid-cols-2 gap-3 sm:mt-10 sm:flex sm:flex-wrap sm:items-center">
                {tiktokUrl ? (
                  <a
                    href={tiktokUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center justify-center rounded-full bg-lc-primary px-5 py-2.5 text-sm font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:px-6"
                  >
                    TikTok
                  </a>
                ) : null}

                {directionsUrl ? (
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center justify-center rounded-full border border-lc-border bg-lc-surface px-5 py-2.5 text-sm font-semibold text-lc-text transition-colors hover:border-lc-primary hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:px-6"
                  >
                    Get Directions
                  </a>
                ) : null}
              </div>
            </div>

            {/* 5. RIGHT COLUMN (~45%) / BOTTOM (Mobile): Responsive Interactive Google Map */}
            <div className="relative h-[300px] w-full overflow-hidden border-t border-lc-border bg-lc-surface-muted sm:h-[360px] lg:h-[440px] lg:self-center lg:border-t-0">
              {mapEmbedUrl ? (
                <GoogleMapEmbed
                  src={mapEmbedUrl}
                  title={`${businessName} Burger and Pizza location on Google Maps`}
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
