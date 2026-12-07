# Phase 12.1 — Little Canada Public Business Website Architecture & Requirements Audit

**Audit Date:** December 7, 2026  
**Project Directory:** `C:\Users\biniy\Desktop\Dev\Little-Canada`  
**Scope:** Architecture and requirements audit only (no source, schema, dependency, or build configuration changes).

---

## 1. Executive Summary

- **Verified:** Little Canada is a Next.js `16.4.6` App Router application (`react: 19.3.0`, TypeScript, Tailwind CSS v4 with `@tailwindcss/turbopack: 4.3.3`, PostgreSQL + Prisma). It already includes a complete `--lc-*` design system with light/dark/system theme support, a public menu service (`getPublicMenu()` / `GET /api/menu`), QR table ordering (`/t/[qrToken]`), order tracking (`/track/[token]`), and role-protected operational workspaces (`/staff`, `/kitchen`, `/admin/*`).
- **Verified:** The root route (`src/app/page.tsx`) is currently a minimal placeholder card (`QR-Based Table Ordering System`). Replacing `/` with the public business homepage and adding `/menu`, `/about`, `/gallery`, and `/contact` inside a dedicated `(public)` route group introduces **zero route conflicts** with existing operational routes.
- **Recommendation:** Use a `(public)` route group (`src/app/(public)/layout.tsx`) to provide the Qissa-inspired storytelling shell (top navigation, theme toggle, WhatsApp CTA, footer) while keeping `/t/[qrToken]`, `/track/[token]`, `/login`, `/staff`, `/kitchen`, and `/admin/*` completely untouched. Reuse `getPublicMenu()` for `/` featured items and `/menu`, store static gallery/hero assets under `public/`, and centralize business contact/hours/social details in `src/lib/config/public-business.ts`.

---

## 2. Existing Project Architecture Findings

### Verified Findings
- **Framework & Runtime (`package.json`, `next.config.ts`):**
  - `next: 16.4.6`, `react: 19.3.0`, `react-dom: 19.3.0`, `typescript: ^5`.
  - `next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true`, configures `turbopack.rules["*.css"]` with `@tailwindcss/turbopack` (`4.3.3`), and sets security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).
  - No `postcss.config.*` or `tailwind.config.*` exists; Tailwind v4 is compiled via `@tailwindcss/turbopack` (`npm run dev`, `npm run build && npm run start`).
- **Domain Structure (`src/features/`, `src/lib/`):**
  - Feature-sliced architecture under `src/features/` (`admin`, `auth`, `menu`, `orders`, `payments`, `reports`, `staff`, `table-sessions`, `tables`).
  - Shared primitives live in `src/components/ui/`, cross-cutting layout/brand/theme components in `src/components/shared/` and `src/components/theme/`, and constants/config in `src/lib/constants/app.ts` and `src/lib/config/env.ts`.

---

## 3. Existing Route and Layout Findings

### Verified Findings
- **Root Layout (`src/app/layout.tsx`):**
  - Loads `Geist` (`--font-geist-sans`) and `Geist_Mono` (`--font-geist-mono`), injects `THEME_INIT_SCRIPT` in `<head>`, wraps `{children}` in `<ThemeProvider>`, and applies `bg-lc-bg text-lc-text`.
- **Current Routes (`src/app/`):**
  - `/` (`src/app/page.tsx`): Minimal placeholder card using `BrandWordmark`, `ThemeToggle`, and `Card`.
  - `/t/[qrToken]` (`src/app/t/[qrToken]/page.tsx`): Customer QR ordering experience wrapped in `<Suspense>`.
  - `/track/[token]` (`src/app/track/[token]/page.tsx`): Customer live order tracker.
  - `(auth)/login` (`src/app/(auth)/login/page.tsx`): Staff login page.
  - `(staff)/admin/*`, `(staff)/staff/*`, `(staff)/kitchen/*`: Role-protected routes guarded server-side via `resolveProtectedRouteAccess()` and wrapped in `StaffShell`.
  - `/api/*` and `/api-docs`: Backend APIs and Swagger UI.
- **Conflict Check:** None of `/`, `/menu`, `/about`, `/gallery`, or `/contact` exist under `src/app/` (admin menu lives at `/admin/menu`).

### Recommendations
- Place `/`, `/menu`, `/about`, `/gallery`, and `/contact` inside `src/app/(public)/` with a shared `src/app/(public)/layout.tsx` (public header + footer).
- Leave `/t/[qrToken]`, `/track/[token]`, `(auth)/login`, and `(staff)/*` outside `(public)` so their dedicated layouts remain unchanged.

---

## 4. Design System Reuse Recommendations

### Verified Findings
- **Color & Surface Tokens (`src/app/globals.css`):**
  - Brand: `--lc-primary: #c62828`, `--lc-primary-hover: #a91f1f`, `--lc-primary-active: #8e1919`, `--lc-primary-foreground: #ffffff`, `--lc-primary-soft`.
  - Light surfaces/text: `--lc-bg: #f8fafc`, `--lc-surface: #ffffff`, `--lc-surface-elevated: #ffffff`, `--lc-surface-muted: #f1f5f9`, `--lc-text: #111827`, `--lc-text-secondary: #64748b`, `--lc-border: #e2e8f0`.
  - Dark surfaces/text (`.dark`): `--lc-bg: #0f172a`, `--lc-surface: #1e293b`, `--lc-surface-elevated: #273449`, `--lc-surface-muted: #162032`, `--lc-text: #f8fafc`, `--lc-text-secondary: #94a3b8`, `--lc-border: #334155`.
  - Mapped into Tailwind v4 `@theme inline` (`bg-lc-bg`, `bg-lc-surface`, `text-lc-text`, `text-lc-primary`, `border-lc-border`, etc.).
- **Theming (`src/components/theme/theme-provider.tsx`, `theme-toggle.tsx`):**
  - Supports `light`, `dark`, and `system` via `lc-theme-preference` in `localStorage` and `.dark` class on `<html>` (`@custom-variant dark (&:where(.dark, .dark *));`).
- **Reusable UI Primitives (`src/components/ui/`, `src/components/shared/`):**
  - `BrandWordmark`, `ThemeToggle`, `Button`, `Card`, `Badge`, `EmptyState`, `PageHeader`, `Dialog`.
  - Note: `cn()` does not deduplicate conflicting Tailwind classes (discovered during Phase 11 QA on `Badge` `inline-flex` vs `hidden`), so responsive hide/show utilities should wrap components in a `<span>`/`<div>` when needed.

### Recommendations
- Reuse all `--lc-*` tokens and `BrandWordmark` / `ThemeToggle` / `Button` / `Card` / `Badge` primitives so the public website shares Little Canada's Canadian red, white, and charcoal identity and seamlessly supports Light, Dark, and System themes.
- Create public-website-specific section wrappers (e.g., `PublicNavbar`, `PublicFooter`, `HeroVideoSection`, `SectionContainer`) for Qissa-inspired editorial spacing and storytelling without altering `StaffShell` or customer QR components.

---

## 5. Product / Menu Integration Findings

### Verified Findings
- **Prisma Schema (`prisma/schema.prisma`):**
  - `Category` (`id`, `name`, `description`, `sortOrder`, `isActive`).
  - `Product` (`id`, `categoryId`, `name`, `description`, `price: Decimal(10,2)`, `imageUrl: String?`, `isActive`, `isAvailable`, `sortOrder`).
- **Existing Public Menu Service & API (`src/features/menu/service.ts`, `src/app/api/menu/route.ts`):**
  - `GET /api/menu` calls `getPublicMenu()`, which queries active categories (`where: { isActive: true }`) ordered by `sortOrder asc, name asc` and active products (`where: { isActive: true }`) ordered by `sortOrder asc, name asc`, returning `{ categories: [...] }` with formatted `price: product.price.toFixed(2)`, `imageUrl`, and `isAvailable`.
  - `isAvailable: false` products remain visible in the menu DTO (so customers can see out-of-stock status).

### Recommendations
- **No backend or schema changes are required.** Both the homepage Featured Menu preview and `/menu` can read directly from `getPublicMenu()` (in Server Components wrapped in `<Suspense>`, or via `/api/menu`).
- Filter out empty categories (`category.products.length > 0`) in the public presentation layer, and display an `Unavailable` badge when `product.isAvailable === false` without exposing any add-to-cart or online checkout buttons on `/menu` (ordering remains strictly QR-table-based via `/t/[qrToken]`).

---

## 6. Image and Gallery Strategy

### Verified Findings
- **Existing Product Image Storage (`src/features/menu/upload.ts`, `public/`):**
  - Admin uploads save validated images (`JPEG`, `PNG`, `WebP`, `GIF`, max `5 MB`) to `public/uploads/products/<uuid>.<ext>` and store `imageUrl: "/uploads/products/<filename>"`.
  - `public/` currently contains only starter SVGs (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`); `public/uploads/products/` does not yet have files on disk in this workspace.

### Recommendations
- **Project-Managed Static Assets (No CMS / No Gallery Dashboard):**
  - Store curated public site images under `public/images/gallery/` and `public/images/hero/` and define metadata (filename, alt text, category tag, aspect ratio) in a typed TypeScript manifest (`src/lib/config/public-gallery.ts`).
- **Recommended Formats & Dimensions:**
  - Format: **WebP** (primary) or optimized **JPEG** (`< 250 KB` per gallery photo; `< 150 KB` for hero poster).
  - Hero poster (`public/images/hero/hero-poster.webp`): `1920×1080` (`16:9`).
  - Gallery / About / Atmosphere photos (`public/images/gallery/*.webp`): `1200×900` (`4:3`) or `1200×1200` (`1:1`), `1600px` max width for wide feature shots.
- **Rendering:** Use standard `next/image` (with `sizes` and `loading="lazy"` below the fold) for static `public/images/*` assets, and clean `<img>` or `next/image` with fallback placeholder for optional `product.imageUrl` items (since `product.imageUrl` may be `null` or `/uploads/products/*`).

---

## 7. Hero Video Implementation Strategy

### Verified Findings
- **CSS & Motion Setup:** Tailwind CSS v4 is active (`@import "tailwindcss";`) and supports `motion-reduce:` variants as well as `prefers-reduced-motion` media queries. No video assets exist in `public/` yet.

### Recommendations
- **Asset Locations:**
  - Demo/final video: `public/videos/hero-demo.mp4` (and optional `public/videos/hero-demo.webm`).
  - Poster / fallback image: `public/images/hero/hero-poster.webp`.
  - Configure video source, poster path, and alt/aria description in `src/lib/config/public-business.ts` (or `heroConfig`) so swapping the demo video for the client's final video requires changing **one config value / file replacement** with zero component redesign.
- **Component Architecture (`HeroVideoSection` client wrapper + static shell):**
  - Render `<video autoPlay muted loop playsInline preload="metadata" poster={hero.posterSrc} aria-hidden="true">` inside a relative container (`min-h-[75vh] sm:min-h-[85vh]`) with a dark gradient scrim (`bg-gradient-to-b from-black/65 via-black/45 to-black/75`) so white headline text and Canadian red (`bg-lc-primary`) / outline CTAs maintain high contrast in both light and dark themes.
  - **Reduced-Motion & Mobile Data Handling:** Check `window.matchMedia("(prefers-reduced-motion: reduce)")` (and optionally `navigator.connection?.saveData`) in a small client effect; when enabled, pause/omit `<video>` playback and render the high-resolution `poster` image cleanly.
  - **Video Compression Guidelines (for demo & final video):**
    - Format: H.264 `.mp4` (`yuv420p`, `faststart` moov atom at front) + optional VP9 `.webm`.
    - Resolution & Duration: `1280×720` or `1920×1080`, `8–15s` seamless loop, **no audio track** (`-an`), target **`<= 4–6 MB`**.

---

## 8. WhatsApp & Social Configuration Strategy

### Verified Findings
- `src/lib/constants/app.ts` currently holds only `APP_NAME`, `APP_DESCRIPTION`, `DEFAULT_APP_URL`, and `DEFAULT_BUSINESS_TIMEZONE` (`America/Toronto`). No business address, phone, WhatsApp, or social URLs exist in the codebase.

### Recommendations
- Create a single typed configuration module `src/lib/config/public-business.ts` (with clearly marked placeholder/TBD values until the client supplies final details) containing:
  - Restaurant display name, tagline, short about summary.
  - Street address, Google Maps link/coordinates (optional), phone number (`tel:` href + display string).
  - WhatsApp number (E.164 digits only for `https://wa.me/<digits>?text=...`) and pre-filled inquiry message.
  - Opening hours array (`{ dayLabel, hours }`).
  - Social media links (`instagram`, `facebook`, `tiktok`, etc., rendered conditionally only when non-empty).
- **Assumption:** Actual phone, WhatsApp number, physical address, opening hours, and social handles are not in the repository and must be provided by the client before launch.

---

## 9. SEO and Accessibility Recommendations

### Verified Findings
- `src/app/layout.tsx` defines global `metadata.title` (`default: APP_NAME`, `template: "%s | Little Canada"`) and `metadata.description`.
- `X-Frame-Options: DENY` is set in `next.config.ts` (note: this prevents framing Little Canada, while outbound Google Maps links or static embeds should be checked if iframes are ever used—preferring a direct "Open in Maps" link avoids third-party iframe overhead).

### Recommendations
- **Metadata & Open Graph:** Add `metadataBase` (resolved from `DEFAULT_APP_URL` / `NEXT_PUBLIC_APP_URL`) and Open Graph (`title`, `description`, `type: "website"`, `images`) in `src/app/layout.tsx` or `src/app/(public)/layout.tsx`, plus page-specific `metadata` exports on `/`, `/menu`, `/about`, `/gallery`, and `/contact`.
- **Semantic Headings:** Enforce one `<h1>` per page (e.g., Hero headline on `/`, page title on `/menu`, `/about`, `/gallery`, `/contact`) with logical `<h2>`/`<h3>` hierarchy.
- **Image & Video Accessibility:** Meaningful `alt` text on all `next/image` elements, `aria-hidden="true"` on the decorative background hero `<video>`, and `prefers-reduced-motion` fallback to the static poster.
- **Navigation & Keyboard Accessibility:** Accessible mobile drawer/menu toggle (`aria-expanded`, `aria-controls`, `Escape` to close, focus-visible `outline-lc-primary` rings matching `StaffShell` patterns).

---

## 10. Performance and Compatibility Risks

1. **`next.config.ts` `cacheComponents: true` (High Compatibility Importance):**
   - **Verified:** `cacheComponents: true` is enabled. Any Server Component reading dynamic data (`getPublicMenu()` from PostgreSQL) without `<Suspense>` or caching will fail Next.js 16 production build checks.
   - **Mitigation:** Wrap dynamic menu sections on `/` and `/menu` in `<Suspense fallback={...}>` (matching the existing pattern in `src/app/t/[qrToken]/page.tsx`).
2. **Large Hero Video Payloads:**
   - **Mitigation:** Enforce `preload="metadata"`, muted no-audio H.264 `.mp4` (`<= 4–6 MB`), poster image fallback, and reduced-motion/save-data respect.
3. **Turbopack-Only Tailwind CSS v4 Build:**
   - **Verified:** `@tailwindcss/turbopack` is used without `postcss.config.*`. All verification builds and production builds must continue using `npm run build` (Turbopack), never `next build --webpack`.
4. **Theme Switching Flash & Contrast:**
   - **Verified:** `THEME_INIT_SCRIPT` prevents FOUC; however, hero text over video/photography must always sit over a dark scrim with explicit white text (`text-white`) regardless of light/dark theme.
5. **Protected Route Isolation:**
   - **Verified:** `/admin/*`, `/staff`, `/kitchen`, and `/api/admin/*` rely on `resolveProtectedRouteAccess` and `requireRequestRole`. Public pages must only call `getPublicMenu()` / `GET /api/menu` and never import admin/staff services.

---

## 11. Proposed Component and Folder Structure

```text
src/
├── app/
│   └── (public)/
│       ├── layout.tsx              # PublicNavbar + <main> + PublicFooter
│       ├── page.tsx                # / Homepage (Qissa-inspired sections)
│       ├── menu/page.tsx           # /menu Public menu (reuses getPublicMenu)
│       ├── about/page.tsx          # /about Story, heritage, values
│       ├── gallery/page.tsx        # /gallery Curated food & café gallery
│       └── contact/page.tsx        # /contact Location, hours, WhatsApp, social
├── features/
│   └── public-site/
│       ├── components/
│       │   ├── public-navbar.tsx
│       │   ├── public-footer.tsx
│       │   ├── hero-video-section.tsx
│       │   ├── welcome-section.tsx
│       │   ├── featured-menu-section.tsx
│       │   ├── about-preview-section.tsx
│       │   ├── gallery-preview-section.tsx
│       │   ├── contact-hours-section.tsx
│       │   ├── public-menu-browser.tsx
│       │   └── gallery-grid.tsx
│       └── types.ts
└── lib/
    └── config/
        ├── public-business.ts      # Centralized contact, WhatsApp, hours, social, hero video config
        └── public-gallery.ts       # Static gallery asset manifest
public/
├── videos/                         # hero-demo.mp4 (swappable)
└── images/
    ├── hero/                       # hero-poster.webp
    └── gallery/                    # Curated food & café photos
```

---

## 12. Proposed Implementation Sequence (Phases 12.2–12.6)

- **Phase 12.2 — Public Config, Layout Shell & Navigation:** Create `public-business.ts`, `public-gallery.ts`, `(public)/layout.tsx`, `PublicNavbar` (desktop + accessible mobile drawer), and `PublicFooter` with WhatsApp & social links.
- **Phase 12.3 — Homepage (`/`) & Hero Video Component:** Build `HeroVideoSection` (swappable video/poster, scrim, reduced-motion fallback), `WelcomeSection`, `FeaturedMenuSection` (via `getPublicMenu` + `<Suspense>`), `AboutPreviewSection`, `GalleryPreviewSection`, and `ContactHoursSection`.
- **Phase 12.4 — Public Menu (`/menu`) & Gallery (`/gallery`):** Build `PublicMenuBrowser` (category filter, search/availability badges, zero checkout/cart UI) and `GalleryGrid` (responsive photo grid with lightbox/dialog preview).
- **Phase 12.5 — About (`/about`) & Contact (`/contact`) + SEO Metadata:** Build `/about` and `/contact` (WhatsApp click-to-chat, phone, address, hours, social links) and add page-level metadata + Open Graph tags.
- **Phase 12.6 — Cross-Viewport, Light/Dark & Turbopack Browser QA:** Verify `/`, `/menu`, `/about`, `/gallery`, `/contact` alongside `/t/[qrToken]`, `/login`, `/staff`, `/kitchen`, `/admin` in Chrome (`360×800` to `1440×900`, Light/Dark, zero overflows, zero console errors) and run `tsc`, `lint`, and existing test suites.

---

## 13. Files Likely to Be Created or Modified by Phase

| Phase | Files Created | Files Modified |
| :--- | :--- | :--- |
| **12.2** | `src/lib/config/public-business.ts`, `src/lib/config/public-gallery.ts`, `src/features/public-site/types.ts`, `src/features/public-site/components/public-navbar.tsx`, `src/features/public-site/components/public-footer.tsx`, `src/app/(public)/layout.tsx` | None (or optional Open Graph defaults in `src/app/layout.tsx`) |
| **12.3** | `src/features/public-site/components/hero-video-section.tsx`, `welcome-section.tsx`, `featured-menu-section.tsx`, `about-preview-section.tsx`, `gallery-preview-section.tsx`, `contact-hours-section.tsx`, `src/app/(public)/page.tsx`, demo hero media in `public/videos/` & `public/images/hero/` | Remove/replace `src/app/page.tsx` when moving `/` to `src/app/(public)/page.tsx` |
| **12.4** | `src/features/public-site/components/public-menu-browser.tsx`, `gallery-grid.tsx`, `src/app/(public)/menu/page.tsx`, `src/app/(public)/gallery/page.tsx`, gallery images in `public/images/gallery/` | None |
| **12.5** | `src/app/(public)/about/page.tsx`, `src/app/(public)/contact/page.tsx` | `src/app/layout.tsx` (metadataBase / Open Graph if added globally) |
| **12.6** | `docs/phase-12.6-public-website-qa.md` (if requested) | Any targeted responsive/accessibility fixes discovered in QA |

---

## 14. Risks, Dependencies & Unresolved Questions

1. **Client Business Details (Unresolved):** Official street address, phone number, WhatsApp number, opening hours, and social media URLs are not in the codebase and will need client confirmation (use clear placeholder constants in `public-business.ts` until provided).
2. **Demo Media Assets (Dependency):** Demo hero video, poster image, and initial gallery images must be supplied or prepared for Phase 12.3/12.4.
3. **Hero Video Swappability:** Swapping the demo video later assumes the client provides an H.264 `.mp4` (ideally `<= 6 MB`, muted) plus a matching `16:9` poster image.
4. **Menu Availability Display:** Decide whether `/menu` should show `isAvailable: false` items with an "Unavailable today" badge (recommended, matching `getPublicMenu()`) or hide them.

---

## 15. Confirmation of Existing Functionality Preservation

Extending the application with `src/app/(public)/*` and `src/features/public-site/*` **preserves all existing ordering and staff functionality**:
- `/t/[qrToken]` and `/track/[token]` remain isolated with their existing components and APIs (`/api/tables/verify`, `/api/orders`, `/api/orders/track/[token]`).
- `/login`, `/staff`, `/kitchen`, and `/admin/*` keep their existing layouts, `StaffShell`, RBAC guards (`resolveProtectedRouteAccess`), and API routes untouched.
- No Prisma schema changes, no duplicate product tables, and no changes to `next.config.ts` or `@tailwindcss/turbopack` build workflows are required.
