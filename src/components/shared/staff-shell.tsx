"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import {
  MobileBottomNav,
  type MobileBottomNavItem,
} from "@/components/shared/mobile-bottom-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { logoutStaff } from "@/features/auth/login-client";
import {
  groupStaffNavItems,
  type StaffNavItem,
} from "@/features/auth/navigation";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import type { SafeStaffUser } from "@/features/auth/types";
import type { KitchenStatusFilter } from "@/features/orders/tracking-kitchen-client";
import { cn } from "@/lib/utils/cn";

interface StaffShellProps {
  user: SafeStaffUser;
  navItems: readonly StaffNavItem[];
  children: ReactNode;
}

const ROOT_WORKSPACES = new Set(["/admin", "/staff", "/kitchen"]);

const KITCHEN_QUICK_FILTERS: ReadonlyArray<{
  label: string;
  filter: KitchenStatusFilter;
}> = [
  { label: "Active", filter: "ACTIVE" },
  { label: "Preparing", filter: "PREPARING" },
  { label: "Ready", filter: "READY" },
  { label: "History", filter: "SERVED" },
];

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

function NavItemIcon({ href, className = "h-4 w-4 shrink-0" }: { href: string; className?: string }) {
  if (href === "/admin" || href === "/staff") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <rect x="3" y="3" width="6" height="6" rx="1.2" />
        <rect x="11" y="3" width="6" height="6" rx="1.2" />
        <rect x="3" y="11" width="6" height="6" rx="1.2" />
        <rect x="11" y="11" width="6" height="6" rx="1.2" />
      </svg>
    );
  }
  if (href.includes("menu")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <path strokeLinecap="round" d="M4 5.5h12M4 10h12M4 14.5h8" />
      </svg>
    );
  }
  if (href.includes("table-sessions")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <circle cx="10" cy="10" r="6.5" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6.5V10l2.5 1.5" />
      </svg>
    );
  }
  if (href.includes("tables")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <rect x="3" y="4" width="5" height="5" rx="1" />
        <rect x="12" y="4" width="5" height="5" rx="1" />
        <rect x="3" y="12" width="5" height="5" rx="1" />
        <path strokeLinecap="round" d="M12 12h2v2h-2zM15 15h2v2h-2z" />
      </svg>
    );
  }
  if (href.includes("reports")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 15.5V10M8.5 15.5V6.5M13 15.5V11.5M17 15.5V4.5" />
      </svg>
    );
  }
  if (href.includes("kitchen")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 13.5h12M5.5 13.5a4.5 4.5 0 0 1 9 0M10 7.5V6" />
      </svg>
    );
  }
  if (href.includes("settings")) {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <circle cx="10" cy="10" r="2.75" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 3.25v1.5M10 15.25v1.5M3.25 10h1.5M15.25 10h1.5M5.23 5.23l1.06 1.06M13.71 13.71l1.06 1.06M14.77 5.23l-1.06 1.06M6.29 13.71l-1.06 1.06" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <circle cx="10" cy="7" r="3" />
      <path strokeLinecap="round" d="M4.5 16.5a5.5 5.5 0 0 1 11 0" />
    </svg>
  );
}

function KitchenFilterIcon({
  filter,
  className = "h-4 w-4 shrink-0",
}: {
  filter: KitchenStatusFilter;
  className?: string;
}) {
  if (filter === "PREPARING") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 13.5h12M5.5 13.5a4.5 4.5 0 0 1 9 0M10 7.5V6" />
      </svg>
    );
  }
  if (filter === "READY") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <circle cx="10" cy="10" r="6.75" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m7 10.25 2 2 4-4.5" />
      </svg>
    );
  }
  if (filter === "SERVED") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
        <circle cx="10" cy="10" r="6.5" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6.5V10l2.5 1.5" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <path strokeLinecap="round" d="M4 6h12M4 10h12M4 14h8" />
    </svg>
  );
}

function MoreIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <circle cx="4.5" cy="10" r="1.5" />
      <circle cx="10" cy="10" r="1.5" />
      <circle cx="15.5" cy="10" r="1.5" />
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
  const availableItems = navItems.filter((item) => item.isAvailable);
  const groups = groupStaffNavItems(availableItems);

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
              const active = isNavItemActive(pathname, item.href);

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [activeKitchenFilter, setActiveKitchenFilter] =
    useState<KitchenStatusFilter>("ACTIVE");

  const availableNavItems = navItems.filter((item) => item.isAvailable);
  const breadcrumb = getPageBreadcrumb(pathname, availableNavItems);

  useEffect(() => {
    const handleSync = (event: Event) => {
      const custom = event as CustomEvent<KitchenStatusFilter>;
      if (custom.detail) {
        setActiveKitchenFilter(custom.detail);
      }
    };
    window.addEventListener("lc-kitchen-filter-changed", handleSync);
    return () => {
      window.removeEventListener("lc-kitchen-filter-changed", handleSync);
    };
  }, []);

  function selectKitchenFilter(filter: KitchenStatusFilter) {
    setActiveKitchenFilter(filter);
    window.dispatchEvent(
      new CustomEvent<KitchenStatusFilter>("lc-kitchen-filter", {
        detail: filter,
      }),
    );
  }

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

  // Dedicated minimal KDS shell for KITCHEN users (maximizes order-card space)
  if (user.role === "KITCHEN") {
    return (
      <div className="flex min-h-screen flex-col bg-lc-bg text-lc-text">
        <header className="sticky top-0 z-30 border-b border-lc-border bg-lc-surface/95 backdrop-blur">
          <div aria-hidden="true" className="h-1 w-full bg-lc-primary" />
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-3">
              <BrandWordmark subtitle="Kitchen" />
              <span className="hidden sm:inline-flex">
                <Badge variant="primary">KITCHEN</Badge>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden text-xs text-lc-text-secondary md:inline">
                {user.name}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isLoggingOut}
                isLoading={isLoggingOut}
                onClick={handleLogout}
                className="h-9 shrink-0 whitespace-nowrap px-2.5 sm:px-3"
              >
                {isLoggingOut ? "..." : "Sign out"}
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 sm:p-6 md:pb-8">
          {children}
        </main>

        {/* Mobile Bottom Quick-Filter Bar for Kitchen */}
        <MobileBottomNav
          ariaLabel="Kitchen quick filters"
          activeVariant="solid"
          items={KITCHEN_QUICK_FILTERS.map((item) => {
            const isSelected =
              activeKitchenFilter === item.filter ||
              (item.filter === "SERVED" &&
                (activeKitchenFilter === "CANCELLED" ||
                  activeKitchenFilter === "ALL"));
            return {
              key: item.filter,
              label: item.label,
              active: isSelected,
              onClick: () => selectKitchenFilter(item.filter),
              icon: <KitchenFilterIcon filter={item.filter} />,
            };
          })}
        />
      </div>
    );
  }

  const canAccessKitchen = (
    ROLE_POLICIES.KITCHEN_OPERATIONS as readonly string[]
  ).includes(user.role);

  const mobileBottomItems =
    user.role === "STAFF"
      ? [
          { label: "Overview", href: "/staff" },
          { label: "Tables", href: "/admin/tables" },
          { label: "Sessions", href: "/admin/table-sessions" },
        ]
      : [
          { label: "Overview", href: "/admin" },
          { label: "Menu", href: "/admin/menu" },
          { label: "Sessions", href: "/admin/table-sessions" },
          { label: "Reports", href: "/admin/reports" },
        ];

  const isMoreActive =
    user.role === "ADMIN" &&
    (isNavItemActive(pathname, "/admin/tables") ||
      isNavItemActive(pathname, "/admin/staff") ||
      isNavItemActive(pathname, "/admin/settings") ||
      isNavItemActive(pathname, "/kitchen"));

  return (
    <div className="flex min-h-screen flex-col bg-lc-bg text-lc-text lg:flex-row">
      {/* Desktop Sticky Sidebar (>= 1024px) */}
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
            navItems={availableNavItems}
            pathname={pathname}
            collapsed={sidebarCollapsed}
          />
        </nav>

        <div className="space-y-3 border-t border-lc-border p-3">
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

      {/* Mobile Compact Header (< 768px) */}
      <header className="sticky top-0 z-30 border-b border-lc-border bg-lc-surface/95 backdrop-blur md:hidden">
        <div aria-hidden="true" className="h-1 w-full bg-lc-primary" />
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <BrandWordmark subtitle="" />
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="hidden sm:inline-flex">
              <Badge variant="primary">{user.role}</Badge>
            </span>
            {user.role === "STAFF" ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isLoggingOut}
                isLoading={isLoggingOut}
                onClick={handleLogout}
                className="h-9 shrink-0 whitespace-nowrap px-2.5"
              >
                {isLoggingOut ? "..." : "Sign out"}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Tablet Compact Top Header & Horizontal Nav (768px - 1023px) */}
      <header className="sticky top-0 z-30 hidden border-b border-lc-border bg-lc-surface/95 backdrop-blur md:block lg:hidden">
        <div aria-hidden="true" className="h-1 w-full bg-lc-primary" />
        <div className="flex items-center justify-between gap-4 px-5 py-2.5">
          <BrandWordmark subtitle="Staff Portal" />
          <div className="flex items-center gap-2.5">
            <Badge variant="primary">{user.role}</Badge>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isLoggingOut}
              isLoading={isLoggingOut}
              onClick={handleLogout}
              className="h-9"
            >
              {isLoggingOut ? "..." : "Sign out"}
            </Button>
          </div>
        </div>
        <nav
          aria-label="Tablet staff navigation"
          className="flex gap-1.5 overflow-x-auto border-t border-lc-border px-5 py-2"
        >
          {availableNavItems.map((item) => {
            const active = isNavItemActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary",
                  active
                    ? "bg-lc-primary text-lc-primary-foreground shadow-xs"
                    : "text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text",
                )}
              >
                <NavItemIcon href={item.href} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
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

        <main className="flex-1 p-4 pb-24 sm:p-6 md:pb-6 lg:p-8">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (< 768px) */}
      <MobileBottomNav
        ariaLabel="Mobile bottom navigation"
        items={[
          ...mobileBottomItems.map(
            (item): MobileBottomNavItem => ({
              key: item.href,
              label: item.label,
              href: item.href,
              active: isNavItemActive(pathname, item.href),
              icon: <NavItemIcon href={item.href} className="h-4 w-4 shrink-0" />,
            }),
          ),
          ...(user.role === "ADMIN"
            ? [
                {
                  key: "more",
                  label: "More",
                  active: isMoreActive || moreOpen,
                  ariaExpanded: moreOpen,
                  ariaControls: "admin-more-sheet",
                  onClick: () => setMoreOpen(true),
                  icon: <MoreIcon className="h-4 w-4 shrink-0" />,
                } satisfies MobileBottomNavItem,
              ]
            : []),
        ]}
      />

      {/* Admin Mobile More Sheet */}
      {user.role === "ADMIN" ? (
        <Dialog
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          titleId="admin-more-sheet-title"
          variant="sheet"
          maxWidth="sm"
        >
          <div id="admin-more-sheet" className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  id="admin-more-sheet-title"
                  className="text-base font-bold text-lc-text"
                >
                  More Destinations
                </h2>
                <p className="text-xs text-lc-text-secondary">
                  {user.name} • {user.role}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close more menu"
                onClick={() => setMoreOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-semibold text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text focus-visible:outline-2 focus-visible:outline-lc-primary"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1.5">
              <Link
                href="/admin/tables"
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl border border-lc-border px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-lc-primary",
                  isNavItemActive(pathname, "/admin/tables")
                    ? "border-lc-primary/30 bg-lc-primary-soft text-lc-primary"
                    : "bg-lc-surface text-lc-text hover:bg-lc-surface-muted",
                )}
              >
                <NavItemIcon href="/admin/tables" />
                <span>Tables &amp; QR</span>
              </Link>

              <Link
                href="/admin/staff"
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl border border-lc-border px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-lc-primary",
                  isNavItemActive(pathname, "/admin/staff")
                    ? "border-lc-primary/30 bg-lc-primary-soft text-lc-primary"
                    : "bg-lc-surface text-lc-text hover:bg-lc-surface-muted",
                )}
              >
                <NavItemIcon href="/admin/staff" />
                <span>Staff Accounts</span>
              </Link>

              <Link
                href="/admin/settings"
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl border border-lc-border px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-lc-primary",
                  isNavItemActive(pathname, "/admin/settings")
                    ? "border-lc-primary/30 bg-lc-primary-soft text-lc-primary"
                    : "bg-lc-surface text-lc-text hover:bg-lc-surface-muted",
                )}
              >
                <NavItemIcon href="/admin/settings" />
                <span>Account Settings</span>
              </Link>

              {canAccessKitchen ? (
                <Link
                  href="/kitchen"
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-xl border border-lc-border px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-lc-primary",
                    isNavItemActive(pathname, "/kitchen")
                      ? "border-lc-primary/30 bg-lc-primary-soft text-lc-primary"
                      : "bg-lc-surface text-lc-text hover:bg-lc-surface-muted",
                  )}
                >
                  <NavItemIcon href="/kitchen" />
                  <span>Kitchen</span>
                </Link>
              ) : null}
            </div>

            <Button
              type="button"
              variant="secondary"
              disabled={isLoggingOut}
              isLoading={isLoggingOut}
              onClick={handleLogout}
              className="h-11 w-full"
            >
              {isLoggingOut ? "Signing out..." : "Sign out"}
            </Button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
