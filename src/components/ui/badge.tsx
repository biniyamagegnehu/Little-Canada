import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

export type BadgeVariant =
  | "neutral"
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "info";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: "border-lc-border bg-lc-surface-muted text-lc-text-secondary",
  primary: "border-lc-primary/30 bg-lc-primary-soft text-lc-primary",
  success: "border-lc-success-border bg-lc-success-bg text-lc-success",
  warning: "border-lc-warning-border bg-lc-warning-bg text-lc-warning",
  danger: "border-lc-danger-border bg-lc-danger-bg text-lc-danger",
  info: "border-lc-info-border bg-lc-info-bg text-lc-info",
};

export function Badge({
  className,
  variant = "neutral",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        BADGE_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}
