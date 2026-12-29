"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  maxWidth?: "sm" | "md" | "lg" | "xl";
  variant?: "center" | "sheet";
  disableClose?: boolean;
  showBrandAccent?: boolean;
  children?: ReactNode;
}

const MAX_WIDTH_CLASSES: Record<
  NonNullable<DialogProps["maxWidth"]>,
  string
> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-3xl",
};

export function Dialog({
  open,
  onClose,
  titleId,
  maxWidth = "md",
  variant = "center",
  disableClose = false,
  showBrandAccent = true,
  children,
}: DialogProps) {
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open || disableClose) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, disableClose, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (!disableClose && event.target === event.currentTarget) {
          onClose();
        }
      }}
      className={cn(
        "fixed inset-0 z-50 flex justify-center bg-black/50 backdrop-blur-[1px]",
        variant === "sheet"
          ? "items-end sm:items-center sm:p-4"
          : "items-center p-4",
      )}
    >
      <div
        className={cn(
          "max-h-[92vh] w-full overflow-y-auto border border-lc-border bg-lc-surface text-lc-text shadow-lg",
          variant === "sheet"
            ? "rounded-t-2xl sm:rounded-2xl"
            : "rounded-2xl",
          MAX_WIDTH_CLASSES[maxWidth],
        )}
      >
        {showBrandAccent ? (
          <div aria-hidden="true" className="h-1.5 w-full bg-lc-primary" />
        ) : null}
        {children}
      </div>
    </div>
  );
}
