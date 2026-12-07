export interface PublicNavItem {
  readonly label: string;
  readonly href: string;
}

export const PUBLIC_NAV_ITEMS: readonly PublicNavItem[] = [
  { label: "Home", href: "/" },
  { label: "Menu", href: "/menu" },
  { label: "About", href: "/about" },
  { label: "Gallery", href: "/gallery" },
  { label: "Contact", href: "/contact" },
];
