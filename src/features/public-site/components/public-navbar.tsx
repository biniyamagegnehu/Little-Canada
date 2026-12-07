"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { PUBLIC_NAV_ITEMS } from "@/features/public-site/types";
import {
  getWhatsAppChatUrl,
  PUBLIC_BUSINESS_CONFIG,
} from "@/lib/config/public-business";
import { cn } from "@/lib/utils/cn";

const MOBILE_NAV_ID = "public-mobile-nav";

function isPublicRouteActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function MenuIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        className="h-5 w-5"
      >
        <path strokeLinecap="round" d="M5 5l10 10M15 5L5 15" />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      className="h-5 w-5"
    >
      <path strokeLinecap="round" d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" />
    </svg>
  );
}

export function PublicNavbar() {
  const pathname = usePathname() ?? "/";
  const [openAtPath, setOpenAtPath] = useState<string | null>(null);
  const mobileMenuOpen = openAtPath === pathname;
  const toggleButtonRef = useRef<HTMLButtonElement>(null);

  const whatsAppUrl = getWhatsAppChatUrl(PUBLIC_BUSINESS_CONFIG);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenAtPath(null);
        toggleButtonRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-lc-border bg-lc-surface/95 backdrop-blur">
      <div aria-hidden="true" className="h-1 w-full bg-lc-primary" />
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label={`${PUBLIC_BUSINESS_CONFIG.businessName} home`}
          onClick={() => setOpenAtPath(null)}
          className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lc-primary"
        >
          <BrandWordmark subtitle="" />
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
                  active
                    ? "bg-lc-primary-soft text-lc-primary"
                    : "text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-2.5 md:flex">
          <ThemeToggle variant="cycle" />
          {whatsAppUrl ? (
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-lg bg-lc-primary px-3.5 py-2 text-xs font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
            >
              WhatsApp
            </a>
          ) : null}
        </div>

        {/* Mobile Controls */}
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle variant="cycle" />
          <button
            ref={toggleButtonRef}
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-controls={MOBILE_NAV_ID}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() =>
              setOpenAtPath((prev) => (prev === pathname ? null : pathname))
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-lc-border bg-lc-surface text-lc-text transition-colors hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
          >
            <MenuIcon open={mobileMenuOpen} />
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div
          id={MOBILE_NAV_ID}
          className="border-t border-lc-border bg-lc-surface px-4 py-4 md:hidden"
        >
          <nav aria-label="Mobile primary navigation">
            <ul className="space-y-1">
              {PUBLIC_NAV_ITEMS.map((item) => {
                const active = isPublicRouteActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpenAtPath(null)}
                      className={cn(
                        "flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary",
                        active
                          ? "bg-lc-primary text-lc-primary-foreground shadow-xs"
                          : "text-lc-text hover:bg-lc-surface-muted",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {whatsAppUrl ? (
            <div className="mt-4 border-t border-lc-border pt-4">
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpenAtPath(null)}
                className="flex min-h-11 w-full items-center justify-center rounded-lg bg-lc-primary px-4 py-2.5 text-sm font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
              >
                Chat on WhatsApp
              </a>
            </div>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
