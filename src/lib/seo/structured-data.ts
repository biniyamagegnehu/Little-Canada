import {
  getConfiguredSocialLinks,
  getPublicSiteUrl,
  PUBLIC_BUSINESS_CONFIG,
  type PublicBusinessConfig,
} from "@/lib/config/public-business";

export function buildRestaurantJsonLd(
  config: PublicBusinessConfig = PUBLIC_BUSINESS_CONFIG,
): Record<string, unknown> {
  const siteUrl = getPublicSiteUrl(config);
  const description = config.shortDescription.trim();
  const phone = config.phone.e164.trim();
  const street = config.address.street.trim();
  const city = config.address.city.trim();
  const postalCode = config.address.postalCode.trim();
  const country = config.address.country.trim();
  const socialLinks = getConfiguredSocialLinks(config).map((s) => s.url);

  const hasAddress = Boolean(street || city || postalCode || country);

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: config.businessName,
    servesCuisine: ["Burgers", "Pizza", "Café"],
  };

  if (description) {
    data.description = description;
  }

  if (siteUrl) {
    data.url = siteUrl.toString();
  }

  if (phone) {
    data.telephone = phone;
  }

  if (hasAddress) {
    data.address = {
      "@type": "PostalAddress",
      ...(street ? { streetAddress: street } : {}),
      ...(city ? { addressLocality: city } : {}),
      ...(postalCode ? { postalCode } : {}),
      ...(country ? { addressCountry: country } : {}),
    };
  }

  if (socialLinks.length > 0) {
    data.sameAs = socialLinks;
  }

  return data;
}

export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
