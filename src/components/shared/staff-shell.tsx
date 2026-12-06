"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { logoutStaff } from "@/features/auth/login-client";
import {
  groupStaffNavItems,
  type StaffNavItem,
} from "@/features/auth/navigation";
import type { SafeStaffUser } from "@/features/auth/types";
import { cn } from "@/lib/utils/cn";

interface StaffShellProps {
  user: SafeStaffUser;
  navItems: readonly StaffNavItem[];
  children: ReactNode;
}

const ROOT_WORKSPACES = new Set(["/admin", "/staff", "/kitchen"]);

function isNavItemActive(pathname: string, href: string): boolean {
  if (ROOT_WORKSPACES.has(href)) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getPageBreadcrumb(
  pathname: string,
  navItems: readonly StaffNavItem[],
): { section: string; title: string } {
  const matched = navItems.find(
    (item) => item.isAvailable && isNavItemActive(pathname, item.href),
  );
  if (matched) {
    return {
      section: matched.group ?? "Main",
      title: matched.label,
    };
  }
  return { section: "Portal", title: "Workspace" };
}

function NavItemIcon({ href }: { href: string }) {
  const cls = "h-4 w-4 shrink-0";
  if (href === "/admin" || href === "/staff") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={cls}>
        <rect x="3" y="3" width="6" height="6" rx="1.2" />
        <rect x="11" y="3" width="6" height="6" rx="1.2" />
        <rect x="3" y="11" width="6" height="6" rx="1.2" />
        <rect x="11" y="11" width="6" height="6" rx="1.2" />
      </svg>
    );
  }
  if (href.includes("menu")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={cls}>
        <path strokeLinecap="round" d="M4 5.5h12M4 10h12M4 14.5h8" />
      </svg>
    );
  }
  if (href.includes("table-sessions")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={cls}>
        <circle cx="10" cy="10" r="6.5" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6.5V10l2.5 1.5" />
      </svg>
    );
  }
  if (href.includes("tables")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={cls}>
        <rect x="3" y="4" width="5" height="5" rx="1" />
        <rect x="12" y="4" width="5" height="5" rx="1" />
        <rect x="3" y="12" width="5" height="5" rx="1" />
        <path strokeLinecap="round" d="M12 12h2v2h-2zM15 15h2v2h-2z" />
      </svg>
    );
  }
  if (href.includes("payments")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={cls}>
        <rect x="2.5" y="4.5" width="15" height="11" rx="2" />
        <path d="M2.5 8.5h15" />
      </svg>
    );
  }
  if (href.includes("reports")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={cls}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 15.5V10M8.5 15.5V6.5M13 15.5V11.5M17 15.5V4.5" />
      </svg>
    );
  }
  if (href.includes("kitchen")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={cls}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 13.5h12M5.5 13.5a4.5 4.5 0 0 1 9 0M10 7.5V6" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={cls}>
      <circle cx="10" cy="7" r="3" />
      <path strokeLinecap="round" d="M4.5 16.5a5.5 5.5 0 0 1 11 0" />
    </svg>
  );
}

function StaffNavList({
  navItems,
  pathname,
  collapsed = false,
  onNavigate,
}: {
  navItems: readonly StaffNavItem[];
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const groups = groupStaffNavItems(navItems);

  return (
    <div className="space-y-5">
      {groups.map(({ group, items }) => (
        <div key={group} className="space-y-1">
          {!collapsed ? (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-lc-text-secondary">
              {group}
            </p>
          ) : (
            <div
              aria-hidden="true"
              className="mx-2 my-2 border-t border-lc-border"
            />
          )}
          <ul className="space-y-1">
            {items.map((item) => {
              const active =
                item.isAvailable && isNavItemActive(pathname, item.href);

              if (!item.isAvailable) {
                return (
                  <li key={item.href}>
                    <span
                      aria-disabled="true"
                      title={
                        collapsed
                          ? `${item.label} (Coming soon)`
                          : "Coming soon"
                      }
                      className={cn(
                        "flex cursor-not-allowed items-center rounded-lg px-3 py-2 text-sm font-medium text-lc-text-secondary/65",
                        collapsed ? "justify-center" : "justify-between",
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <NavItemIcon href={item.href} />
                        {!collapsed ? <span>{item.label}</span> : null}
                      </span>
                      {!collapsed ? (
                        <span className="rounded bg-lc-surface-muted px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-lc-text-secondary uppercase">
                          Soon
                        </span>
                      ) : null}
                    </span>
                  </li>
                );
              }

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : undefined}
                    onClick={onNavigate}
                    className={cn(
                      "flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary",
                      collapsed ? "justify-center" : "gap-2.5",
                      active
                        ? "bg-lc-primary text-lc-primary-foreground shadow-xs"
                        : "text-lc-text hover:bg-lc-surface-muted",
                    )}
                  >
                    <NavItemIcon href={item.href} />
                    {!collapsed ? <span>{item.label}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function StaffShell({ user, navItems, children }: StaffShellProps) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const breadcrumb = getPageBreadcrumb(pathname, navItems);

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
    <div className="flex min-h-screen flex-col bg-lc-bg text-lc-text lg:flex-row">
      {/* Desktop Sticky Sidebar */}
      <aside
        aria-label="Staff navigation"
        className={cn(
          "hidden shrink-0 flex-col border-r border-lc-border bg-lc-surface transition-[width] duration-150 lg:sticky lg:top-0 lg:flex lg:h-screen",
          sidebarCollapsed ? "w-20" : "w-64",
        )}
      >
        <div aria-hidden="true" className="h-1.5 w-full bg-lc-primary" />
        <div
          className={cn(
            "flex items-center border-b border-lc-border py-4",
            sidebarCollapsed ? "justify-center px-2" : "justify-between px-4",
          )}
        >
          {!sidebarCollapsed ? (
            <BrandWordmark subtitle="Staff Portal" />
          ) : (
            <span
              aria-label="Little Canada"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-lc-primary text-xs font-bold text-white"
            >
              LC
            </span>
          )}
          <button
            type="button"
            aria-label={
              sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className="rounded-lg border border-lc-border bg-lc-surface p-1.5 text-xs text-lc-text-secondary transition-colors hover:bg-lc-surface-muted hover:text-lc-text focus-visible:outline-2 focus-visible:outline-lc-primary"
          >
            {sidebarCollapsed ? "→" : "←"}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <StaffNavList
            navItems={navItems}
            pathname={pathname}
            collapsed={sidebarCollapsed}
          />
        </nav>

        <div className="space-y-3 border-t border-lc-border p-3">
          {!sidebarCollapsed ? (
            <ThemeToggle variant="segmented" />
          ) : (
            <div className="flex justify-center">
              <ThemeToggle variant="cycle" />
            </div>
          )}

          {!sidebarCollapsed ? (
            <div className="rounded-xl border border-lc-border bg-lc-surface-muted p-3">
              <p className="truncate text-sm font-semibold text-lc-text">
                {user.name}
              </p>
              <p className="truncate text-xs text-lc-text-secondary">
                {user.email}
              </p>
              <Badge variant="primary" className="mt-2">
                {user.role}
              </Badge>
            </div>
          ) : null}

          <Button
            type="button"
            variant="secondary"
            size={sidebarCollapsed ? "sm" : "md"}
            disabled={isLoggingOut}
            isLoading={isLoggingOut}
            onClick={handleLogout}
            title={sidebarCollapsed ? "Sign out" : undefined}
            className="w-full"
          >
            {sidebarCollapsed
              ? isLoggingOut
                ? "..."
                : "Out"
              : isLoggingOut
                ? "Signing out..."
                : "Sign out"}
          </Button>
        </div>
      </aside>

      {/* Mobile / Tablet Header */}
      <header className="sticky top-0 z-30 border-b border-lc-border bg-lc-surface lg:hidden">
        <div aria-hidden="true" className="h-1 w-full bg-lc-primary" />
        <div className="flex items-center justify-between px-4 py-3">
          <BrandWordmark subtitle="" />
          <div className="flex items-center gap-2">
            <ThemeToggle variant="cycle" />
            <Badge variant="primary">{user.role}</Badge>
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
              className="rounded-lg border border-lc-border bg-lc-surface px-3 py-1.5 text-sm font-medium text-lc-text hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-lc-primary"
            >
              {mobileMenuOpen ? "Close" : "Menu"}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div
            id="mobile-staff-nav"
            className="border-t border-lc-border bg-lc-surface px-4 py-4 shadow-md"
          >
            <nav aria-label="Mobile staff navigation">
              <StaffNavList
                navItems={navItems}
                pathname={pathname}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </nav>
            <div className="mt-4 border-t border-lc-border pt-4">
              <p className="text-sm font-semibold text-lc-text">{user.name}</p>
              <p className="text-xs text-lc-text-secondary">{user.email}</p>
              <Button
                type="button"
                variant="secondary"
                disabled={isLoggingOut}
                isLoading={isLoggingOut}
                onClick={handleLogout}
                className="mt-3 w-full"
              >
                {isLoggingOut ? "Signing out..." : "Sign out"}
              </Button>
            </div>
          </div>
        ) : null}
      </header>

      {/* Main Column with Desktop Top Header */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="hidden h-14 items-center justify-between border-b border-lc-border bg-lc-surface px-6 lg:flex">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-lc-text-secondary">{breadcrumb.section}</span>
            <span aria-hidden="true" className="text-lc-border">
              /
            </span>
            <span className="font-semibold text-lc-text">
              {breadcrumb.title}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-lc-text-secondary">
              Signed in as{" "}
              <strong className="font-semibold text-lc-text">
                {user.name}
              </strong>
            </span>
            <Badge variant="primary">{user.role}</Badge>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
