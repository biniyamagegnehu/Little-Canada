"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { PUBLIC_NAV_ITEMS } from "@/features/public-site/types";
import {
  getWhatsAppChatUrl,
  PUBLIC_BUSINESS_CONFIG,
} from "@/lib/config/public-business";
import { cn } from "@/lib/utils/cn";

function isPublicRouteActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PublicNavbar() {
  const pathname = usePathname() ?? "/";
  const [isScrolled, setIsScrolled] = useState(false);

  const isHomePage = pathname === "/";
  const isTransparentHero = isHomePage && !isScrolled;
  const whatsAppUrl = getWhatsAppChatUrl(PUBLIC_BUSINESS_CONFIG);

  useEffect(() => {
    if (!isHomePage) return;

    const updateNavBackground = () => {
      const heroEl = document.getElementById("home-hero");
      const navThreshold = 68;
      if (heroEl) {
        setIsScrolled(heroEl.getBoundingClientRect().bottom <= navThreshold);
      } else {
        setIsScrolled(window.scrollY >= window.innerHeight - navThreshold);
      }
    };

    updateNavBackground();
    window.addEventListener("scroll", updateNavBackground, { passive: true });
    window.addEventListener("resize", updateNavBackground, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateNavBackground);
      window.removeEventListener("resize", updateNavBackground);
    };
  }, [isHomePage]);

  return (
    <header
      className={cn(
        "z-40 transition-colors duration-200",
        isHomePage ? "fixed inset-x-0 top-0" : "sticky top-0",
        isTransparentHero
          ? "border-b border-transparent bg-transparent text-white"
          : "border-b border-lc-border bg-lc-surface/95 text-lc-text backdrop-blur",
      )}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label={`${PUBLIC_BUSINESS_CONFIG.businessName} home`}
          className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lc-primary"
        >
          <BrandWordmark
            subtitle=""
            tone={isTransparentHero ? "light" : "brand"}
          />
        </Link>

        {/* Desktop Navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {PUBLIC_NAV_ITEMS.map((item) => {
            const active = isPublicRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary",
                  isTransparentHero
                    ? active
                      ? "bg-white/20 text-white"
                      : "text-white/90 hover:bg-white/15 hover:text-white"
                    : active
                      ? "bg-lc-primary-soft text-lc-primary"
                      : "text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Actions */}
        {whatsAppUrl ? (
          <div className="flex items-center gap-2.5">
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-lg bg-lc-primary px-3.5 py-2 text-xs font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
            >
              WhatsApp
            </a>
          </div>
        ) : null}
      </div>
    </header>
  );
}
