"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  PUBLIC_BUSINESS_CONFIG,
  type HeroMediaConfig,
} from "@/lib/config/public-business";

interface HeroVideoSectionProps {
  hasVideoAsset?: boolean;
  hasPosterAsset?: boolean;
}

interface NetworkInformationLike {
  saveData?: boolean;
}

function buildYouTubeEmbedUrl(videoId: string): string {
  const params = new URLSearchParams({
    autoplay: "1",
    mute: "1",
    controls: "0",
    disablekb: "1",
    fs: "0",
    iv_load_policy: "3",
    cc_load_policy: "0",
    loop: "1",
    playlist: videoId,
    playsinline: "1",
    enablejsapi: "1",
    rel: "0",
    modestbranding: "1",
  });

  return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
}

function sendYouTubeCommand(
  iframe: HTMLIFrameElement | null,
  func: "mute" | "playVideo",
) {
  iframe?.contentWindow?.postMessage(
    JSON.stringify({ event: "command", func, args: [] }),
    "https://www.youtube.com",
  );
}

interface HeroBackgroundPlayerProps {
  heroMedia: HeroMediaConfig;
  hasVideoAsset: boolean;
  onPlaybackError: () => void;
}

/**
 * Isolated background video renderer supporting YouTube (temporary/demo)
 * and client-owned MP4 assets without coupling to hero layout markup.
 */
function HeroBackgroundPlayer({
  heroMedia,
  hasVideoAsset,
  onPlaybackError,
}: HeroBackgroundPlayerProps) {
  const [frameReady, setFrameReady] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revealAndPlay = () => {
    sendYouTubeCommand(iframeRef.current, "mute");
    sendYouTubeCommand(iframeRef.current, "playVideo");
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    revealTimerRef.current = setTimeout(() => {
      setFrameReady(true);
    }, 350);
  };

  useEffect(() => {
    if (heroMedia.provider !== "youtube") return;

    // Fallback in case the iframe finished loading before React attached `onLoad`
    const fallbackTimer = setTimeout(() => {
      sendYouTubeCommand(iframeRef.current, "mute");
      sendYouTubeCommand(iframeRef.current, "playVideo");
      setFrameReady(true);
    }, 1200);

    const retryPlayTimer = setTimeout(() => {
      sendYouTubeCommand(iframeRef.current, "mute");
      sendYouTubeCommand(iframeRef.current, "playVideo");
    }, 2200);

    return () => {
      clearTimeout(fallbackTimer);
      clearTimeout(retryPlayTimer);
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    };
  }, [heroMedia.provider, heroMedia.youtubeVideoId]);

  if (heroMedia.provider === "youtube") {
    const videoId = heroMedia.youtubeVideoId.trim();
    if (!videoId) return null;

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20 overflow-hidden"
      >
        <iframe
          ref={iframeRef}
          src={buildYouTubeEmbedUrl(videoId)}
          title={`${PUBLIC_BUSINESS_CONFIG.businessName} background video`}
          tabIndex={-1}
          aria-hidden="true"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={revealAndPlay}
          onError={onPlaybackError}
          className={`pointer-events-none absolute top-1/2 left-1/2 h-[56.25vw] min-h-full w-[177.78svh] min-w-full -translate-x-1/2 -translate-y-1/2 border-0 transition-opacity duration-500 ${
            frameReady ? "opacity-100" : "opacity-0"
          }`}
        />
      </div>
    );
  }

  if (!hasVideoAsset || !heroMedia.videoSrc) {
    return null;
  }

  return (
    <video
      aria-hidden="true"
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      onError={onPlaybackError}
      className="pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover"
    >
      <source src={heroMedia.videoSrc} type="video/mp4" />
    </video>
  );
}

export function HeroVideoSection({
  hasVideoAsset = false,
  hasPosterAsset = false,
}: HeroVideoSectionProps) {
  const { businessName, heroMedia } = PUBLIC_BUSINESS_CONFIG;
  const [preferStaticFallback, setPreferStaticFallback] = useState(false);
  const [playerErrored, setPlayerErrored] = useState(false);

  useEffect(() => {
    const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const connection = (
      navigator as Navigator & { connection?: NetworkInformationLike }
    ).connection;

    const evaluatePlaybackConditions = () => {
      const reducedMotion = Boolean(motionQuery?.matches);
      const saveData = Boolean(connection?.saveData);
      setPreferStaticFallback(reducedMotion || saveData);
    };

    evaluatePlaybackConditions();
    motionQuery?.addEventListener("change", evaluatePlaybackConditions);
    return () => {
      motionQuery?.removeEventListener("change", evaluatePlaybackConditions);
    };
  }, []);

  const shouldRenderPlayer =
    heroMedia.enableBackgroundPlayback &&
    !preferStaticFallback &&
    !playerErrored;

  const youtubePosterUrl =
    heroMedia.provider === "youtube" && heroMedia.youtubeVideoId.trim()
      ? `https://i.ytimg.com/vi/${encodeURIComponent(heroMedia.youtubeVideoId.trim())}/hqdefault.jpg`
      : null;

  return (
    <section
      id="home-hero"
      aria-label={`${businessName} hero`}
      className="relative isolate flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden bg-slate-950 pt-16 text-white"
    >
      {/* Atmospheric charcoal + Canadian-red fallback backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-30 bg-[radial-gradient(circle_at_top_center,rgba(198,40,40,0.28),transparent_58%),linear-gradient(160deg,#090d16_0%,#111827_55%,#18181b_100%)]"
      />

      {/* Configurable poster image placed behind the video player */}
      {hasPosterAsset ? (
        <Image
          src={heroMedia.posterSrc}
          alt=""
          fill
          priority
          sizes="100vw"
          aria-hidden="true"
          className="-z-[25] object-cover"
        />
      ) : youtubePosterUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={youtubePosterUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-[25] h-full w-full object-cover"
        />
      ) : null}

      {/* Background video player (motion-allowed, non-saveData) */}
      {shouldRenderPlayer ? (
        <HeroBackgroundPlayer
          heroMedia={heroMedia}
          hasVideoAsset={hasVideoAsset}
          onPlaybackError={() => setPlayerErrored(true)}
        />
      ) : null}

      {/* Dark gradient scrim for crisp foreground legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-b from-black/75 via-black/55 to-black/85"
      />

      {/* Centered editorial foreground content */}
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-20 text-center sm:px-6 lg:px-8">
        <p className="inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-black/30 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.24em] text-white/95 backdrop-blur-xs sm:text-xs">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-xs bg-lc-primary"
          />
          BURGERS &bull; PIZZA &bull; CAFÉ
        </p>

        <h1 className="mt-6 text-4xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl">
          Little Canada Burger and Pizza
        </h1>

        <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg lg:text-xl">
          Discover the taste of Little Canada — made for good moments and great
          company.
        </p>

        <div className="mt-7 flex flex-row flex-wrap items-center justify-center gap-2.5 sm:mt-9 sm:gap-4">
          <Link
            href="/menu"
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-white/40 bg-white/10 px-4 py-2 text-xs font-semibold tracking-wide text-white backdrop-blur-xs transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:min-h-12 sm:px-7 sm:py-3 sm:text-sm"
          >
            Explore Our Menu
          </Link>
          <Link
            href="/about"
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-lc-primary px-4 py-2 text-xs font-semibold tracking-wide text-white shadow-sm transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:min-h-12 sm:px-7 sm:py-3 sm:text-sm"
          >
            Our Story
          </Link>
        </div>
      </div>

      {/* Subtle bottom scroll indicator */}
      <div
        aria-hidden="true"
        className="pb-6 text-center text-[11px] font-medium uppercase tracking-[0.25em] text-white/65"
      >
        <span className="block">Scroll</span>
        <span className="mx-auto mt-1.5 block h-5 w-px bg-white/40" />
      </div>
    </section>
  );
}
