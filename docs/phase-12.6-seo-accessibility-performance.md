# Phase 12.6 — SEO, Accessibility & Performance Optimization

**Completion Date:** December 7, 2026  
**Project Directory:** `C:\Users\biniy\Desktop\Dev\Little-Canada`

---

## 1. Files Created and Modified

### Created
- `src/lib/seo/public-metadata.ts` — Shared metadata builder (`buildPublicPageMetadata`) generating unique titles, descriptions, Open Graph, Twitter/X cards, indexable `robots`, and canonical URLs (only when `PUBLIC_BUSINESS_CONFIG.siteUrl` is configured).
- `src/lib/seo/structured-data.ts` — Schema.org `Restaurant` JSON-LD builder (`buildRestaurantJsonLd`, `serializeJsonLd`) reading only verified fields from `PUBLIC_BUSINESS_CONFIG` and omitting empty/TBD values.
- `src/app/robots.ts` — Next.js `MetadataRoute.Robots` allowing `/`, `/menu`, `/about`, `/gallery`, `/contact` and disallowing `/admin`, `/staff`, `/kitchen`, `/login`, `/t/`, `/track/`, `/api/`, `/api-docs`.
- `src/app/sitemap.ts` — Next.js `MetadataRoute.Sitemap` listing only the 5 public indexable routes (`/`, `/menu`, `/about`, `/gallery`, `/contact`).
- `docs/phase-12.6-seo-accessibility-performance.md` — This completion report.

### Modified
- `src/lib/config/public-business.ts` — Added `siteUrl: ""` placeholder and `getPublicSiteUrl()` helper (never fabricates a production domain).
- `src/app/(public)/layout.tsx` — Added `"Skip to main content"` keyboard skip link, `id="main-content"` (`tabIndex={-1}`) on `<main>`, and `<script type="application/ld+json">` for `Restaurant` structured data.
- `src/features/public-site/components/public-navbar.tsx` — Replaced `mobileMenuOpen` boolean with `openAtPath === pathname` so the mobile drawer closes automatically on any route change (including browser Back/Forward) without `useEffect` `setState`.
- `src/app/(public)/page.tsx`, `src/app/(public)/menu/page.tsx`, `src/app/(public)/about/page.tsx`, `src/app/(public)/gallery/page.tsx`, `src/app/(public)/contact/page.tsx` — Updated to use `buildPublicPageMetadata(...)`.
- `src/app/(auth)/login/page.tsx`, `src/app/t/[qrToken]/page.tsx`, `src/app/track/[token]/page.tsx` — Added `robots: { index: false, follow: false }` so private/operational/QR routes are excluded from search indexing.

---

## 2. SEO & Structured Data Changes

- **Page Metadata:** All 5 public routes now emit unique `<title>`, `<meta name="description">`, `robots: index, follow`, Open Graph (`og:title`, `og:description`, `og:type: "website"`, `og:site_name`), and Twitter/X (`twitter:card: "summary_large_image"`, `twitter:title`, `twitter:description`). Canonical URLs and `metadataBase` are omitted until `PUBLIC_BUSINESS_CONFIG.siteUrl` is populated.
- **Indexing Boundaries:** `/robots.txt` and `/sitemap.xml` expose only `/`, `/menu`, `/about`, `/gallery`, and `/contact`, while `/login`, `/t/[qrToken]`, and `/track/[token]` emit `noindex, nofollow` and operational paths are disallowed in `robots.txt`.
- **JSON-LD (`Restaurant`):** Currently emits `@context: "https://schema.org"`, `@type: "Restaurant"`, `name: "Little Canada"`, and `servesCuisine: ["Burgers", "Pizza", "Café"]`, with `description`, `url`, `telephone`, `address`, and `sameAs` added automatically once configured in `public-business.ts`.

---

## 3. Accessibility & Performance Improvements

- **Accessibility:**
  - Added keyboard `"Skip to main content"` link targeting `<main id="main-content" tabIndex={-1}>` in `src/app/(public)/layout.tsx`.
  - `PublicNavbar` mobile drawer closes automatically on route navigation (`openAtPath === pathname`), link click, and `Escape` (restoring focus to the menu button).
  - Existing accessibility preserved: `GalleryGrid` lightbox (`Dialog`, `Escape`, `ArrowLeft`/`ArrowRight`, trigger focus restoration), single `<h1>` per page, `aria-current="page"`, and `prefers-reduced-motion` hero fallback.
- **Performance:**
  - Public routes remain Server Components by default; only `PublicNavbar`, `HeroVideoSection`, `PublicMenuBrowser`, and `GalleryGrid` are Client Components.
  - `HeroVideoSection` uses `preload="metadata"`, checks `prefers-reduced-motion` and `navigator.connection?.saveData`, and skips rendering `<video>` when assets are absent.
  - Product & gallery cards use explicit `aspect-[4/3]` / aspect-ratio containers and `loading="lazy"` below the fold, with `<Suspense>` boundaries around `getPublicMenu()` for `cacheComponents: true`.

---

## 4. Validation Results

### Static Checks & Automated Tests
| Check | Result | Details |
| :--- | :--- | :--- |
| `npx next typegen` | **Passed** (`exit 0`) | Generated updated route types |
| `npx tsc --noEmit` | **Passed** (`exit 0`) | 0 TypeScript errors |
| `npm run lint` | **Passed** (`exit 0`) | 0 ESLint errors, 0 warnings |
| `npm run test:design-system` | **Passed** (`exit 0`) | `5/5` tests passed |
| `npm run test:menu-ui` | **Passed** (`exit 0`) | `4/4` tests passed |
| `npm run test:nav` (`BypassSandbox: true`) | **Passed** (`exit 0`) | `5/5` tests passed |

### Live HTTP / SSR Verification (`http://localhost:3000`, `next dev` Turbopack)
- `/robots.txt` (`200 OK`): Verified `Allow` for `/`, `/menu`, `/about`, `/gallery`, `/contact` and `Disallow` for `/admin`, `/staff`, `/kitchen`, `/login`, `/t/`, `/track/`, `/api/`, `/api-docs`.
- `/sitemap.xml` (`200 OK`): Verified valid XML containing only `/`, `/menu`, `/about`, `/gallery`, `/contact`.
- `/`, `/menu`, `/about`, `/gallery`, `/contact`: Verified `<title>`, `og:title`, `twitter:card`, and valid parsed `application/ld+json` (`@type: "Restaurant"`).
- `/login`: Verified `noindex` meta robots directive and absence of public OG/JSON-LD.

### Production Build & Browser Inspection
- `npm run build` (`BypassSandbox: true`): **Failed (Environment)** (`exit 1`) due to the pre-existing Windows agent-shell Turbopack worker IPC panic on `globals.css.css` (`creating new process - node process exited before we could connect to it with exit code: 0`).
- **Live Chrome Browser QA (`127.0.0.1:9222`):** Not executed in this turn (QA Chrome instance was not running); multi-viewport (`360px`–`1440px`) and Light/Dark visual verification of the new public routes remains for live browser QA.

---

## 5. Remaining Issues & Client Information Still Required

1. **Client Configuration (`src/lib/config/public-business.ts`):** `siteUrl` (production domain), `shortDescription`, `address` + `mapsUrl`, `phone`, `whatsapp.numberDigits`, `openingHours`, and `social` URLs.
2. **Client Media Assets:** Hero video (`public/videos/hero-demo.mp4`), hero poster (`public/images/hero/hero-poster.webp`), and curated gallery photos (`public/images/gallery/` + `src/lib/config/public-gallery.ts`).
3. **Native-Terminal `npm run build` & Live Chrome QA:** Run `npm run build` in a native Windows terminal and inspect `/`, `/menu`, `/about`, `/gallery`, `/contact` in Chrome at `360px`–`1440px` (Light/Dark).

---

## 6. Confirmation of Existing Functionality Preservation

All existing QR ordering (`/t/[qrToken]`), order tracking (`/track/[token]`), authentication (`/login`), and role-protected operational workflows (`/staff`, `/kitchen`, `/admin/*`), along with Prisma schema and APIs, remain unchanged.

---

## 7. Recommended Next Phase

**Phase 12.7 — Final Public Website Browser QA & Client Content Handover:** Run live Chrome visual/keyboard/theme QA across `/`, `/menu`, `/about`, `/gallery`, and `/contact` (`360×800` to `1440×900`, Light/Dark/System), verify `npm run build && npm run start` in a native Windows terminal, and populate `public-business.ts`, `public-gallery.ts`, and `public/videos/hero-demo.mp4` once client assets are delivered.
