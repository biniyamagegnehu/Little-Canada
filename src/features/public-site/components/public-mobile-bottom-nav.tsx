"use client";

import { usePathname } from "next/navigation";
import {
  MobileBottomNav,
  type MobileBottomNavItem,
} from "@/components/shared/mobile-bottom-nav";
import { PUBLIC_NAV_ITEMS } from "@/features/public-site/types";

function PublicNavIcon({
  href,
  className = "h-4 w-4 shrink-0",
}: {
  href: string;
  className?: string;
}) {
  if (href === "/") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.5 9.5 10 4l6.5 5.5" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M5.5 8.5v7.25a.75.75 0 0 0 .75.75h7.5a.75.75 0 0 0 .75-.75V8.5" />
      </svg>
    );
  }
  if (href === "/menu") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <path strokeLinecap="round" d="M4 5.5h12M4 10h12M4 14.5h8" />
      </svg>
    );
  }
  if (href === "/about") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <circle cx="10" cy="10" r="6.75" />
        <path strokeLinecap="round" d="M10 9.25v4M10 6.5h.01" />
      </svg>
    );
  }
  if (href === "/gallery") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <rect x="3" y="4" width="14" height="12" rx="2" />
        <circle cx="7.5" cy="8.25" r="1.25" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 14 3.5-3.25 2.5 2.25 3-3 2 2.25" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10 17s5-4.3 5-8.25A5 5 0 0 0 5 8.75C5 12.7 10 17 10 17Z" />
      <circle cx="10" cy="8.75" r="1.75" />
    </svg>
  );
}

function isPublicRouteActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PublicMobileBottomNav() {
  const pathname = usePathname() ?? "/";

  const items: MobileBottomNavItem[] = PUBLIC_NAV_ITEMS.map((item) => ({
    key: item.href,
    label: item.label,
    href: item.href,
    active: isPublicRouteActive(pathname, item.href),
    icon: <PublicNavIcon href={item.href} />,
  }));

  return (
    <MobileBottomNav ariaLabel="Public mobile navigation" items={items} />
  );
}
