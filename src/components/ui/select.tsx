import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils/cn";

export interface SelectProps extends ComponentPropsWithRef<"select"> {
  hasError?: boolean;
}

export function Select({ className, hasError = false, ...props }: SelectProps) {
  return (
    <select
      aria-invalid={hasError || undefined}
      className={cn(
        "flex h-10 w-full rounded-lg border bg-lc-surface-muted px-3 text-sm text-lc-text transition-colors focus:bg-lc-surface focus:outline-none focus:ring-2",
        hasError
          ? "border-lc-danger focus:border-lc-danger focus:ring-lc-danger/20"
          : "border-lc-border focus:border-lc-primary focus:ring-lc-primary/20",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}
