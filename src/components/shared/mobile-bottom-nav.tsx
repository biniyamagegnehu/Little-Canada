"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export interface MobileBottomNavItem {
  readonly key: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly href?: string;
  readonly onClick?: () => void;
  readonly active?: boolean;
  readonly badge?: number;
  readonly ariaExpanded?: boolean;
  readonly ariaControls?: string;
}

interface MobileBottomNavProps {
  ariaLabel: string;
  items: readonly MobileBottomNavItem[];
  /** Visual style for active items. Defaults to soft Canadian-red highlight. */
  activeVariant?: "soft" | "solid";
  className?: string;
}

const GRID_COLS_BY_COUNT: Record<number, string> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
  5: "grid-cols-5",
};

/**
 * Shared fixed mobile-only bottom navigation bar (< 768px).
 * Supports both route links and interactive action buttons with safe-area padding.
 */
export function MobileBottomNav({
  ariaLabel,
  items,
  activeVariant = "soft",
  className,
}: MobileBottomNavProps) {
  const gridCols = GRID_COLS_BY_COUNT[items.length] ?? "grid-cols-5";

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-lc-border bg-lc-surface/95 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(15,23,42,0.04)] backdrop-blur md:hidden",
        className,
      )}
    >
      <div className={cn("grid gap-1", gridCols)}>
        {items.map((item) => {
          const isActive = Boolean(item.active);
          const itemClassName = cn(
            "relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary",
            isActive
              ? activeVariant === "solid"
                ? "bg-lc-primary text-lc-primary-foreground shadow-xs"
                : "bg-lc-primary-soft text-lc-primary"
              : "text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text",
          );

          const content = (
            <>
              <span className="relative inline-flex items-center justify-center">
                {item.icon}
                {typeof item.badge === "number" && item.badge > 0 ? (
                  <span
                    aria-label={`${item.badge} items`}
                    className="absolute -top-1.5 -right-2.5 inline-flex min-w-4 items-center justify-center rounded-full bg-lc-primary px-1 text-[10px] leading-4 font-bold text-lc-primary-foreground"
                  >
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                ) : null}
              </span>
              <span className="max-w-full truncate">{item.label}</span>
            </>
          );

          if (item.href) {
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                onClick={item.onClick}
                className={itemClassName}
              >
                {content}
              </Link>
            );
          }

          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={item.ariaExpanded === undefined ? isActive : undefined}
              aria-expanded={item.ariaExpanded}
              aria-controls={item.ariaControls}
              onClick={item.onClick}
              className={itemClassName}
            >
              {content}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
