import Link from "next/link";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { PUBLIC_NAV_ITEMS } from "@/features/public-site/types";
import {
  getConfiguredSocialLinks,
  getWhatsAppChatUrl,
  PUBLIC_BUSINESS_CONFIG,
} from "@/lib/config/public-business";

const COPYRIGHT_YEAR = 2026;

export function PublicFooter() {
  const whatsAppUrl = getWhatsAppChatUrl(PUBLIC_BUSINESS_CONFIG);
  const socialLinks = getConfiguredSocialLinks(PUBLIC_BUSINESS_CONFIG);
  const hasConnectLinks = Boolean(whatsAppUrl) || socialLinks.length > 0;
  const description = PUBLIC_BUSINESS_CONFIG.shortDescription.trim();

  return (
    <footer className="border-t border-lc-border bg-lc-surface text-lc-text">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div
          className={
            hasConnectLinks
              ? "grid gap-8 sm:grid-cols-2 lg:grid-cols-3"
              : "grid gap-8 sm:grid-cols-2"
          }
        >
          {/* Brand Column */}
          <div className="space-y-3">
            <div className="inline-flex">
              <BrandWordmark subtitle={PUBLIC_BUSINESS_CONFIG.tagline} />
            </div>
            {description ? (
              <p className="max-w-sm text-sm leading-relaxed text-lc-text-secondary">
                {description}
              </p>
            ) : null}
          </div>

          {/* Navigation Column */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary">
              Explore
            </h2>
            <nav aria-label="Footer navigation">
              <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-1">
                {PUBLIC_NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="text-lc-text-secondary transition-colors hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          {/* Connect Column (only rendered when real WhatsApp or social links exist) */}
          {hasConnectLinks ? (
            <div className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary">
                Connect
              </h2>
              <ul className="space-y-2 text-sm">
                {whatsAppUrl ? (
                  <li>
                    <a
                      href={whatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-lc-primary transition-colors hover:text-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      Chat on WhatsApp
                    </a>
                  </li>
                ) : null}
                {socialLinks.map((social) => (
                  <li key={social.key}>
                    <a
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-lc-text-secondary transition-colors hover:text-lc-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                    >
                      {social.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="mt-8 border-t border-lc-border pt-6 text-xs text-lc-text-secondary">
          <p>
            &copy; {COPYRIGHT_YEAR} {PUBLIC_BUSINESS_CONFIG.businessName}. All
            rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
