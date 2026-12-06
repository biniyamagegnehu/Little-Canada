import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-dashed border-lc-border bg-lc-surface-muted px-6 py-8 text-center",
        className,
      )}
    >
      <p className="text-sm font-semibold text-lc-text">{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-md text-xs text-lc-text-secondary">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
