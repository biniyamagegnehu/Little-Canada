import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils/cn";

export interface TextareaProps extends ComponentPropsWithRef<"textarea"> {
  hasError?: boolean;
}

export function Textarea({
  className,
  hasError = false,
  ...props
}: TextareaProps) {
  return (
    <textarea
      aria-invalid={hasError || undefined}
      className={cn(
        "w-full rounded-lg border bg-lc-surface-muted px-3.5 py-2.5 text-sm text-lc-text placeholder:text-lc-text-secondary transition-colors focus:bg-lc-surface focus:outline-none focus:ring-2",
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
