# Little Canada — Homepage Hero Redesign

**Completion Date:** December 7, 2026  
**Project Directory:** `C:\Users\biniy\Desktop\Dev\Little-Canada`

---

## 1. Files Changed

### Modified
- `src/lib/config/public-business.ts` — Extended `HeroMediaConfig` with `provider` (`"youtube" | "mp4"`), `youtubeVideoId`, and `enableBackgroundPlayback`; configured temporary YouTube video ID `Y8QpDHaw990`.
- `src/features/public-site/components/hero-video-section.tsx` — Redesigned hero composition inspired by Qissa's restrained full-viewport layout using Little Canada's Canadian red, white, and charcoal identity, with isolated `HeroBackgroundPlayer` supporting YouTube and future MP4 assets.
- `src/app/(public)/page.tsx` — Updated `hasVideoAsset` check to check `publicAssetExists(videoSrc)` only when `provider === "mp4"`.

### Created
- `docs/phase-12-hero-redesign.md` — This completion report.

---

## 2. Design Changes

- **Full-Viewport Composition:** Sized to `min-h-[calc(100svh-3.75rem)]` to account for the sticky `PublicNavbar` without forcing scroll on initial load, with a subtle bottom `Scroll` indicator.
- **Centered Editorial Typography & CTAs:**
  - Eyebrow: `BURGERS • PIZZA • CAFÉ`
  - Main `<h1>`: `Good Food. Great Moments.` (`text-4xl` -> `sm:text-6xl` -> `lg:text-7xl`)
  - Supporting copy: `Discover the taste of Little Canada — made for good moments and great company.`
  - Primary CTA: `Explore Our Menu` → `/menu` (`bg-lc-primary hover:bg-lc-primary-hover text-white`)
  - Secondary CTA: `Our Story` → `/about` (`border-white/40 bg-white/10 text-white hover:bg-white/20`)
- **Theme Consistency:** Dark gradient scrim (`from-black/75 via-black/55 to-black/85`) over a dark charcoal + Canadian-red radial backdrop keeps white hero typography legible in Light, Dark, and System themes.

---

## 3. Video Configuration & Fallback Behavior

- **Centralized Config (`src/lib/config/public-business.ts`):**
  - `provider: "youtube"`
  - `youtubeVideoId: "Y8QpDHaw990"`
  - `videoSrc: "/videos/hero-demo.mp4"` (ready for future client-owned MP4 swap)
  - `posterSrc: "/images/hero/hero-poster.webp"`
  - `enableBackgroundPlayback: true`
- **YouTube Embed (`HeroBackgroundPlayer`):**
  - Uses `https://www.youtube.com/embed/Y8QpDHaw990` with `autoplay=1`, `mute=1`, `controls=0`, `loop=1`, `playlist=Y8QpDHaw990`, `playsinline=1`, `enablejsapi=1`, `rel=0`, `modestbranding=1`.
  - Wrapped in `pointer-events-none`, `aria-hidden="true"`, `tabIndex={-1}`, `loading="lazy"`, and cover-cropped (`h-[56.25vw] min-h-full w-[177.78vh] min-w-full`) so it never traps keyboard focus or creates horizontal overflow.
- **Fallback Behavior:**
  - Initial render and mobile (`< 768px`), `(prefers-reduced-motion: reduce)`, `navigator.connection?.saveData`, `enableBackgroundPlayback: false`, or iframe `onError` use the static poster (`next/image` when `public/images/hero/hero-poster.webp` exists) over the atmospheric charcoal + Canadian-red backdrop.

---

## 4. Validation Results

### Static Checks & Automated Tests
| Check | Result | Details |
| :--- | :--- | :--- |
| `npx tsc --noEmit` | **Passed** (`exit 0`) | 0 TypeScript errors |
| `npm run lint` | **Passed** (`exit 0`) | 0 ESLint errors, 0 warnings |
| `npm run test:design-system` | **Passed** (`exit 0`) | `5/5` tests passed |
| `npm run test:menu-ui` | **Passed** (`exit 0`) | `4/4` tests passed |

### Live HTTP / SSR Verification (`http://localhost:3000/`)
- `Invoke-WebRequest http://localhost:3000/` (`BypassSandbox: true`): **`200 OK`**, confirmed `Good Food. Great Moments.`, `Explore Our Menu`, and `Our Story` render in SSR HTML.

### Production Build & Browser QA
- `npm run build` (`BypassSandbox: true`): **Failed (Environment)** (`exit 1`) due to the pre-existing Windows agent-shell Turbopack worker IPC panic on `globals.css.css` (`creating new process - node process exited before we could connect to it with exit code: 0`).
- **Chrome CDP (`127.0.0.1:9222`):** Not available during this session (`Unable to connect to the remote server`); live desktop YouTube iframe playback and multi-viewport (`360px`–`1440px`) visual inspection should be verified in Chrome once launched.

---

## 5. YouTube Embedding & Permission Notes

- Embedding uses the official YouTube `/embed/` endpoint (`autoplay=1&mute=1`). Note that YouTube may still display subtle branding overlays or restrict embedding depending on the video owner's settings, ad/privacy blockers, or network environment; the poster/atmospheric fallback ensures the hero remains visually complete if the iframe is blocked or unavailable.
- Embedding a third-party YouTube video is temporary for demonstration only and does not grant commercial redistribution rights; replace with a client-owned MP4 (`provider: "mp4"`, `videoSrc`) before production launch.
