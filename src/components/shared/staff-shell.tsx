"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { Button } from "@/components/ui/button";
import { logoutStaff } from "@/features/auth/login-client";
import type { StaffNavItem } from "@/features/auth/navigation";
import type { SafeStaffUser } from "@/features/auth/types";
import { cn } from "@/lib/utils/cn";

interface StaffShellProps {
  user: SafeStaffUser;
  navItems: readonly StaffNavItem[];
  children: ReactNode;
}

function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function StaffNavList({
  navItems,
  pathname,
  onNavigate,
}: {
  navItems: readonly StaffNavItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <ul className="space-y-1">
      {navItems.map((item) => {
        const active = item.isAvailable && isNavItemActive(pathname, item.href);

        if (!item.isAvailable) {
          return (
            <li key={item.href}>
              <span
                aria-disabled="true"
                className="flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-[#6B7280]/70"
              >
                <span>{item.label}</span>
                <span className="rounded bg-[#F5F5F5] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#6B7280] uppercase">
                  Soon
                </span>
              </span>
            </li>
          );
        }

        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                "flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]",
                active
                  ? "bg-[#D80621] text-white"
                  : "text-[#222222] hover:bg-[#F5F5F5]",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function StaffShell({ user, navItems, children }: StaffShellProps) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logoutStaff();
      router.replace("/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F5] text-[#222222] lg:flex-row">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Staff navigation"
        className="hidden w-64 shrink-0 flex-col border-r border-[#E5E7EB] bg-white lg:flex"
      >
        <div aria-hidden="true" className="h-1.5 w-full bg-[#D80621]" />
        <div className="border-b border-[#E5E7EB] px-5 py-5">
          <BrandWordmark subtitle="Staff Portal" />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <StaffNavList navItems={navItems} pathname={pathname} />
        </nav>

        <div className="border-t border-[#E5E7EB] p-4">
          <div className="rounded-lg bg-[#F5F5F5] p-3">
            <p className="truncate text-sm font-semibold text-[#222222]">
              {user.name}
            </p>
            <p className="truncate text-xs text-[#6B7280]">{user.email}</p>
            <span className="mt-2 inline-block rounded bg-white px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[#D80621] uppercase ring-1 ring-[#E5E7EB]">
              {user.role}
            </span>
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={isLoggingOut}
            onClick={handleLogout}
            className="mt-3 w-full"
          >
            {isLoggingOut ? "Signing out..." : "Sign out"}
          </Button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="border-b border-[#E5E7EB] bg-white lg:hidden">
        <div aria-hidden="true" className="h-1 w-full bg-[#D80621]" />
        <div className="flex items-center justify-between px-4 py-3">
          <BrandWordmark subtitle="" />
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#F5F5F5] px-2 py-0.5 text-[11px] font-semibold text-[#D80621] uppercase">
              {user.role}
            </span>
            <button
              type="button"
              aria-label={
                mobileMenuOpen
                  ? "Close navigation menu"
                  : "Open navigation menu"
              }
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-staff-nav"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-sm font-medium text-[#222222] hover:bg-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-[#D80621]"
            >
              {mobileMenuOpen ? "Close" : "Menu"}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div
            id="mobile-staff-nav"
            className="border-t border-[#E5E7EB] bg-white px-4 py-4"
          >
            <nav aria-label="Mobile staff navigation">
              <StaffNavList
                navItems={navItems}
                pathname={pathname}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </nav>
            <div className="mt-4 border-t border-[#E5E7EB] pt-4">
              <p className="text-sm font-semibold text-[#222222]">
                {user.name}
              </p>
              <p className="text-xs text-[#6B7280]">{user.email}</p>
              <Button
                type="button"
                variant="secondary"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="mt-3 w-full"
              >
                {isLoggingOut ? "Signing out..." : "Sign out"}
              </Button>
            </div>
          </div>
        ) : null}
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
