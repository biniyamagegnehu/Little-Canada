"use client";

import { useEffect, useRef, useState } from "react";

interface GoogleMapEmbedProps {
  src: string;
  title: string;
  className?: string;
}

interface ContainerSize {
  width: number;
  height: number;
}

/**
 * Responsive Google Maps iframe wrapper.
 *
 * Waits until the container has non-zero layout dimensions and remounts the
 * iframe (debounced) on significant size changes (e.g. orientation change or
 * responsive viewport switching) so Google Maps' internal tile canvas always
 * fills 100% of its container instead of getting stuck at a small top-left size.
 */
export function GoogleMapEmbed({ src, title, className = "" }: GoogleMapEmbedProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ContainerSize>({ width: 0, height: 0 });
  const resizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const commitSize = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.round(rect.width);
      const nextH = Math.round(rect.height);
      if (nextW <= 0 || nextH <= 0) return;

      setSize((prev) => {
        // Ignore tiny 1-2px subpixel shifts; remount only on real dimension changes
        if (
          prev.width > 0 &&
          Math.abs(prev.width - nextW) < 24 &&
          Math.abs(prev.height - nextH) < 24
        ) {
          return prev;
        }
        return { width: nextW, height: nextH };
      });
    };

    commitSize();

    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      if (resizeTimerRef.current) clearTimeout(resizeTimerRef.current);
      resizeTimerRef.current = setTimeout(commitSize, 200);
    });

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (resizeTimerRef.current) clearTimeout(resizeTimerRef.current);
    };
  }, []);

  const ready = size.width > 0 && size.height > 0;
  // Quantize to 32px buckets to avoid excessive reloads during continuous dragging
  const bucketKey = ready
    ? `${src}::${Math.round(size.width / 32)}x${Math.round(size.height / 32)}`
    : "pending";

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden bg-lc-surface-muted ${className}`}
    >
      {ready ? (
        <iframe
          key={bucketKey}
          src={src}
          title={title}
          width="100%"
          height="100%"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
          className="block touch-auto border-0"
          style={{
            position: "absolute",
            inset: 0,
            display: "block",
            width: "100%",
            height: "100%",
            border: 0,
          }}
        />
      ) : null}
    </div>
  );
}
