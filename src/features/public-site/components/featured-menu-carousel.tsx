"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatEtb } from "@/lib/utils/currency";
import { FEATURED_MENU_CONFIG } from "@/lib/config/public-featured-menu";
import { cn } from "@/lib/utils/cn";

export interface FeaturedMenuCarouselItem {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly price: string;
  readonly categoryName: string;
  readonly imageSrc: string | null;
  readonly isLocalImage: boolean;
}

interface FeaturedMenuCarouselProps {
  items: readonly FeaturedMenuCarouselItem[];
}

function ChevronLeftIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      className="h-4 w-4"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12.5 4.5 7 10l5.5 5.5"
      />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      className="h-4 w-4"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7.5 4.5 13 10l-5.5 5.5"
      />
    </svg>
  );
}

export function FeaturedMenuCarousel({ items }: FeaturedMenuCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(items.length > 1);
  const [isPaused, setIsPaused] = useState(false);

  const updateScrollControls = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const maxScrollLeft = track.scrollWidth - track.clientWidth;
    setCanScrollPrev(track.scrollLeft > 4);
    setCanScrollNext(maxScrollLeft - track.scrollLeft > 4);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const rafId = requestAnimationFrame(updateScrollControls);
    track.addEventListener("scroll", updateScrollControls, { passive: true });
    window.addEventListener("resize", updateScrollControls, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      track.removeEventListener("scroll", updateScrollControls);
      window.removeEventListener("resize", updateScrollControls);
    };
  }, [updateScrollControls, items.length]);

  const scrollByStep = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;

    const prefersReducedMotion = Boolean(
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    );
    const firstCard = track.querySelector<HTMLElement>("[data-featured-card]");
    const step = firstCard
      ? firstCard.offsetWidth + 24
      : Math.round(track.clientWidth * 0.8);

    track.scrollBy({
      left: direction * step,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  // Gentle auto-scroll that respects reduced motion, hover, focus, touch, and tab visibility
  useEffect(() => {
    if (isPaused || items.length <= 1) return;

    const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (motionQuery?.matches) return;

    const intervalId = window.setInterval(() => {
      const track = trackRef.current;
      if (!track || document.visibilityState === "hidden") return;

      const maxScrollLeft = track.scrollWidth - track.clientWidth;
      if (maxScrollLeft <= 4) return;

      if (maxScrollLeft - track.scrollLeft <= 4) {
        track.scrollTo({ left: 0, behavior: "smooth" });
        return;
      }

      const firstCard = track.querySelector<HTMLElement>("[data-featured-card]");
      const step = firstCard
        ? firstCard.offsetWidth + 24
        : Math.round(track.clientWidth * 0.8);

      track.scrollBy({ left: step, behavior: "smooth" });
    }, 3500);

    return () => window.clearInterval(intervalId);
  }, [isPaused, items.length]);

  return (
    <div className="space-y-10 sm:space-y-12">
      {/* Editorial Header + Desktop Controls */}
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-end md:justify-between lg:px-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-lc-primary">
            {FEATURED_MENU_CONFIG.eyebrow}
          </p>
          <h2
            id="featured-menu-heading"
            className="font-serif text-3xl font-semibold tracking-tight text-lc-text sm:text-4xl lg:text-5xl"
          >
            {FEATURED_MENU_CONFIG.heading}
          </h2>
          <p className="text-base leading-relaxed text-lc-text-secondary sm:text-lg">
            {FEATURED_MENU_CONFIG.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Simple desktop previous/next arrow buttons */}
          <div
            className="hidden items-center gap-2 md:flex"
            aria-label="Featured menu navigation"
          >
            <button
              type="button"
              onClick={() => scrollByStep(-1)}
              disabled={!canScrollPrev}
              aria-label="Previous featured menu items"
              className={cn(
                "inline-flex h-11 w-11 items-center justify-center rounded-full border border-lc-border bg-lc-surface text-lc-text transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary motion-reduce:transition-none",
                canScrollPrev
                  ? "hover:border-lc-primary hover:text-lc-primary"
                  : "cursor-not-allowed opacity-40",
              )}
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              onClick={() => scrollByStep(1)}
              disabled={!canScrollNext}
              aria-label="Next featured menu items"
              className={cn(
                "inline-flex h-11 w-11 items-center justify-center rounded-full border border-lc-border bg-lc-surface text-lc-text transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary motion-reduce:transition-none",
                canScrollNext
                  ? "hover:border-lc-primary hover:text-lc-primary"
                  : "cursor-not-allowed opacity-40",
              )}
            >
              <ChevronRightIcon />
            </button>
          </div>

          <Link
            href={FEATURED_MENU_CONFIG.ctaHref}
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-lc-primary px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-white shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary motion-reduce:transition-none"
          >
            {FEATURED_MENU_CONFIG.ctaLabel}
          </Link>
        </div>
      </div>

      {/* Horizontally scrollable product row (only this track scrolls horizontally) */}
      <div className="mx-auto max-w-7xl">
        <div
          ref={trackRef}
          role="region"
          aria-label="Featured menu items"
          tabIndex={0}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onFocusCapture={() => setIsPaused(true)}
          onBlurCapture={() => setIsPaused(false)}
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => setIsPaused(false)}
          className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:gap-6 sm:px-6 lg:px-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden motion-reduce:scroll-auto"
        >
          {items.map((item) => (
            <article
              key={item.id}
              data-featured-card
              className="group flex w-[82vw] max-w-[300px] shrink-0 snap-start flex-col sm:w-[320px] sm:max-w-none lg:w-[360px]"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-lc-surface-muted">
                {item.imageSrc ? (
                  item.isLocalImage ? (
                    <Image
                      src={item.imageSrc}
                      alt={item.name}
                      fill
                      loading="lazy"
                      sizes="(max-width: 640px) 82vw, (max-width: 1024px) 320px, 360px"
                      className="object-cover transition-transform duration-500 ease-out md:group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:md:group-hover:scale-100"
                    />
                  ) : (
                    // External DB product image URLs may use any hostname outside next.config.ts
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageSrc}
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out md:group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:md:group-hover:scale-100"
                    />
                  )
                ) : (
                  <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs font-semibold uppercase tracking-[0.18em] text-lc-text-secondary">
                    {item.categoryName}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-1.5">
                <div className="flex items-baseline justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-lc-text-secondary">
                      {item.categoryName}
                    </p>
                    <h3 className="mt-0.5 text-lg font-semibold tracking-tight text-lc-text sm:text-xl">
                      {item.name}
                    </h3>
                  </div>
                  <span className="shrink-0 text-base font-bold text-lc-primary sm:text-lg">
                    {formatEtb(item.price)}
                  </span>
                </div>

                {item.description ? (
                  <p className="line-clamp-2 text-sm leading-relaxed text-lc-text-secondary">
                    {item.description}
                  </p>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
