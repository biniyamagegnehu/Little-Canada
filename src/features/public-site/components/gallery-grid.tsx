"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import type {
  GalleryAspectRatio,
  PublicGalleryItem,
} from "@/lib/config/public-gallery";
import { cn } from "@/lib/utils/cn";

interface GalleryGridProps {
  items: readonly PublicGalleryItem[];
}

const ASPECT_CLASSES: Record<GalleryAspectRatio, string> = {
  landscape: "aspect-[4/3]",
  square: "aspect-square",
  portrait: "aspect-[3/4]",
  wide: "aspect-[16/9]",
};

export function GalleryGrid({ items }: GalleryGridProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const selectedItem =
    selectedIndex !== null ? (items[selectedIndex] ?? null) : null;

  const handleClose = useCallback(() => {
    setSelectedIndex(null);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

  const handlePrev = useCallback(() => {
    setSelectedIndex((prev) => {
      if (prev === null || items.length === 0) return null;
      return (prev - 1 + items.length) % items.length;
    });
  }, [items.length]);

  const handleNext = useCallback(() => {
    setSelectedIndex((prev) => {
      if (prev === null || items.length === 0) return null;
      return (prev + 1) % items.length;
    });
  }, [items.length]);

  useEffect(() => {
    if (selectedIndex === null) return;
    closeButtonRef.current?.focus();

    const handleArrows = (event: KeyboardEvent) => {
      if (items.length <= 1) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        handlePrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNext();
      }
    };

    document.addEventListener("keydown", handleArrows);
    return () => document.removeEventListener("keydown", handleArrows);
  }, [selectedIndex, items.length, handlePrev, handleNext]);

  if (items.length === 0) {
    return (
      <EmptyState
        title="Gallery photos coming soon"
        description="Curated photography of our burgers, stone-baked pizzas, and café space will be published here once added."
      />
    );
  }

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, index) => {
          const aspectClass =
            ASPECT_CLASSES[item.aspectRatio ?? "landscape"];

          return (
            <button
              key={item.id}
              type="button"
              onClick={(event) => {
                lastTriggerRef.current = event.currentTarget;
                setSelectedIndex(index);
              }}
              aria-label={`View photo: ${item.alt}`}
              className="group relative overflow-hidden rounded-2xl border border-lc-border bg-lc-surface text-left shadow-xs transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
            >
              <div
                className={cn(
                  "relative w-full overflow-hidden bg-lc-surface-muted",
                  aspectClass,
                )}
              >
                <Image
                  src={item.src}
                  alt={item.alt}
                  fill
                  loading={index < 3 ? "eager" : "lazy"}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              {item.category ? (
                <div className="border-t border-lc-border px-4 py-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary">
                    {item.category}
                  </p>
                </div>
              ) : null}
            </button>
          );
        })}
      </div>

      <Dialog
        open={selectedItem !== null}
        onClose={handleClose}
        titleId="gallery-lightbox-title"
        maxWidth="xl"
        variant="center"
      >
        {selectedItem ? (
          <div className="space-y-4 p-4 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2
                  id="gallery-lightbox-title"
                  className="text-base font-semibold text-lc-text sm:text-lg"
                >
                  {selectedItem.alt}
                </h2>
                {selectedItem.category ? (
                  <p className="mt-0.5 text-xs font-medium uppercase tracking-wider text-lc-text-secondary">
                    {selectedItem.category}
                  </p>
                ) : null}
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                aria-label="Close image preview"
                onClick={handleClose}
                className="inline-flex items-center justify-center rounded-lg border border-lc-border bg-lc-surface px-3 py-1.5 text-xs font-semibold text-lc-text transition-colors hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
              >
                Close
              </button>
            </div>

            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-lc-surface-muted">
              <Image
                src={selectedItem.src}
                alt={selectedItem.alt}
                fill
                sizes="(max-width: 768px) 92vw, 768px"
                className="object-contain"
              />
            </div>

            {items.length > 1 ? (
              <div className="flex items-center justify-between gap-3 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handlePrev}
                >
                  &larr; Previous
                </Button>
                <span className="text-xs font-medium text-lc-text-secondary">
                  {(selectedIndex ?? 0) + 1} / {items.length}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleNext}
                >
                  Next &rarr;
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
