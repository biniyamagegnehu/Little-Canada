import Link from "next/link";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import {
  formatWhatsAppUrl,
} from "@/features/business-settings/defaults";
import { getPublicBusinessSettings } from "@/features/business-settings/service";
import { PUBLIC_NAV_ITEMS } from "@/features/public-site/types";

const COPYRIGHT_YEAR = 2026;

export async function PublicFooter() {
  const settings = await getPublicBusinessSettings();
  const whatsAppUrl = formatWhatsAppUrl(
    settings.whatsappNumber,
    settings.whatsappMessage,
  );
  const socialLinks = [
    { key: "instagram", label: "Instagram", url: settings.instagramUrl.trim() },
    { key: "facebook", label: "Facebook", url: settings.facebookUrl.trim() },
    { key: "tiktok", label: "TikTok", url: settings.tiktokUrl.trim() },
  ].filter((item) => item.url.length > 0);
  const hasConnectLinks = Boolean(whatsAppUrl) || socialLinks.length > 0;
  const description = settings.shortDescription.trim();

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
              <BrandWordmark subtitle={settings.tagline} />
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
            &copy; {COPYRIGHT_YEAR} {settings.businessName}. All rights
            reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
