"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PUBLIC_BUSINESS_CONFIG } from "@/lib/config/public-business";

interface HeroVideoSectionProps {
  hasVideoAsset?: boolean;
  hasPosterAsset?: boolean;
}

interface NetworkInformationLike {
  saveData?: boolean;
}

export function HeroVideoSection({
  hasVideoAsset = false,
  hasPosterAsset = false,
}: HeroVideoSectionProps) {
  const { businessName, tagline, heroMedia } = PUBLIC_BUSINESS_CONFIG;
  const [preferStaticFallback, setPreferStaticFallback] = useState(false);
  const [videoErrored, setVideoErrored] = useState(false);

  useEffect(() => {
    const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const connection = (
      navigator as Navigator & { connection?: NetworkInformationLike }
    ).connection;

    const evaluatePreferences = () => {
      const reducedMotion = Boolean(motionQuery?.matches);
      const saveData = Boolean(connection?.saveData);
      setPreferStaticFallback(reducedMotion || saveData);
    };

    evaluatePreferences();
    motionQuery?.addEventListener("change", evaluatePreferences);
    return () => motionQuery?.removeEventListener("change", evaluatePreferences);
  }, []);

  const shouldRenderVideo =
    hasVideoAsset && !preferStaticFallback && !videoErrored;

  return (
    <section
      aria-label={`${businessName} hero`}
      className="relative isolate flex min-h-[72vh] w-full items-center overflow-hidden bg-slate-950 text-white sm:min-h-[82vh]"
    >
      {/* Atmospheric brand backdrop / fallback when video or poster is not yet supplied */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-20 bg-[radial-gradient(circle_at_top_right,rgba(198,40,40,0.34),transparent_52%),linear-gradient(135deg,#0f172a_0%,#1e293b_52%,#111827_100%)]"
      />

      {/* Poster fallback image when available and video is disabled/errored */}
      {hasPosterAsset && !shouldRenderVideo ? (
        <Image
          src={heroMedia.posterSrc}
          alt=""
          fill
          priority
          sizes="100vw"
          aria-hidden="true"
          className="-z-10 object-cover"
        />
      ) : null}

      {/* Configurable muted looping hero video */}
      {shouldRenderVideo ? (
        <video
          aria-hidden="true"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster={hasPosterAsset ? heroMedia.posterSrc : undefined}
          onError={() => setVideoErrored(true)}
          className="absolute inset-0 -z-10 h-full w-full object-cover"
        >
          <source src={heroMedia.videoSrc} type="video/mp4" />
        </video>
      ) : null}

      {/* Dark scrim overlay for readable white typography in all themes */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-b from-black/70 via-black/45 to-black/80"
      />

      <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
        <div className="max-w-2xl space-y-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white backdrop-blur-xs">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-xs bg-lc-primary"
            />
            {tagline}
          </p>

          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
            {businessName}
          </h1>

          {/* Temporary neutral intro copy — replace with client-approved hero copy */}
          <p className="max-w-xl text-base leading-relaxed text-slate-200 sm:text-lg">
            Freshly prepared burgers, stone-baked pizzas, and welcoming café
            hospitality crafted for dine-in guests.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/menu"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-lc-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Explore Menu
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/35 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Visit &amp; Contact
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
