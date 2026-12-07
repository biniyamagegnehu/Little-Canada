# Phase 12.2 — Little Canada Public Website Foundation

**Completion Date:** December 7, 2026  
**Project Directory:** `C:\Users\biniy\Desktop\Dev\Little-Canada`

---

## 1. Files Created and Modified

### Created
- `src/lib/config/public-business.ts` — Centralized, strongly typed public business configuration (`PUBLIC_BUSINESS_CONFIG`) and helpers (`getWhatsAppChatUrl`, `getPhoneHref`, `getConfiguredSocialLinks`).
- `src/lib/config/public-gallery.ts` — Typed static gallery manifest (`PublicGalleryItem`, `GalleryAspectRatio`, `PUBLIC_GALLERY_ITEMS`).
- `src/features/public-site/types.ts` — Public navigation types and `PUBLIC_NAV_ITEMS` (`Home`, `Menu`, `About`, `Gallery`, `Contact`).
- `src/features/public-site/components/public-navbar.tsx` — Responsive, accessible public header (`PublicNavbar` client component).
- `src/features/public-site/components/public-footer.tsx` — Server-rendered public footer (`PublicFooter`).
- `src/app/(public)/layout.tsx` — Route-group layout composing `PublicNavbar`, `<main className="flex-1">`, and `PublicFooter`.
- `docs/phase-12.2-public-website-foundation.md` — This implementation report.

### Modified
- **None.** Existing `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `next.config.ts`, `prisma/schema.prisma`, `/t/[qrToken]`, `/track/[token]`, `(auth)/login`, and `(staff)/*` were not modified.

---

## 2. Configuration Structure

- **Public Business Config (`src/lib/config/public-business.ts`):**
  - Stores `businessName` (`APP_NAME` = `"Little Canada"`), `tagline` (`"Burger • Pizza • Café"`), `shortDescription`, `address` (`street`, `city`, `postalCode`, `country`, `mapsUrl`), `phone` (`display`, `e164`), `whatsapp` (`numberDigits`, `defaultMessage`), `openingHours`, `social` (`instagram`, `facebook`, `tiktok`), and `heroMedia` (`videoSrc`, `posterSrc`, `alt`).
  - Unknown client details (`shortDescription`, `address`, `phone`, `whatsapp.numberDigits`, `openingHours`, `social`) are initialized as empty placeholders.
  - Helper functions `getWhatsAppChatUrl()`, `getPhoneHref()`, and `getConfiguredSocialLinks()` return `null` / `[]` when values are empty so placeholder links are never rendered as real contact actions.
- **Public Gallery Config (`src/lib/config/public-gallery.ts`):**
  - Defines `PublicGalleryItem` (`id`, `src`, `alt`, `category?`, `aspectRatio?`) and initializes `PUBLIC_GALLERY_ITEMS` as an empty `readonly` array ready for Phase 12.4 project-managed images under `public/images/gallery/`.

---

## 3. Public Navbar and Footer Details

- **`PublicNavbar` (`src/features/public-site/components/public-navbar.tsx`):**
  - Renders `BrandWordmark` (`subtitle=""`) inside a home `<Link href="/">`.
  - Renders `PUBLIC_NAV_ITEMS` (`Home`, `Menu`, `About`, `Gallery`, `Contact`) with `aria-current="page"` and Canadian-red active styling (`bg-lc-primary-soft text-lc-primary` on desktop; `bg-lc-primary text-lc-primary-foreground` on mobile).
  - Includes `ThemeToggle` (`variant="cycle"`) and renders the `WhatsApp` CTA button **only** when `getWhatsAppChatUrl()` returns a valid URL.
- **`PublicFooter` (`src/features/public-site/components/public-footer.tsx`):**
  - Server Component rendering `BrandWordmark` (`subtitle={PUBLIC_BUSINESS_CONFIG.tagline}`), optional `shortDescription`, `Explore` navigation links, conditional `Connect` links (WhatsApp + configured social URLs only), and copyright notice (`© 2026 Little Canada. All rights reserved.`).

---

## 4. Responsive Behavior, Theme Integration & Accessibility

- **Responsive Behavior:**
  - Desktop (`md:` / `>= 768px`): horizontal navigation bar with inline links, `ThemeToggle`, and conditional WhatsApp CTA.
  - Mobile (`< 768px`): compact single-line header with `BrandWordmark`, `ThemeToggle`, and hamburger toggle button opening `#public-mobile-nav`.
- **Theme Integration:**
  - Uses `--lc-*` semantic tokens (`bg-lc-surface`, `bg-lc-bg`, `text-lc-text`, `text-lc-text-secondary`, `border-lc-border`, `bg-lc-primary`) and `ThemeToggle`, preserving Light, Dark, and System modes from `RootLayout` (`THEME_INIT_SCRIPT` + `ThemeProvider`).
- **Accessibility:**
  - Mobile toggle button sets `aria-expanded`, `aria-controls="public-mobile-nav"`, and descriptive `aria-label`.
  - Mobile drawer closes on link selection and on `Escape` key press (returning focus to the toggle button).
  - All interactive links and buttons use `focus-visible:outline-2 focus-visible:outline-lc-primary` and mobile touch targets meet `min-h-11` (`44px`).

---

## 5. Route Isolation Confirmation

- `src/app/(public)/layout.tsx` uses a Next.js route group `(public)` without adding URL path segments.
- `src/app/page.tsx` remains untouched in Phase 12.2.
- `/t/[qrToken]`, `/track/[token]`, `/login`, `/staff`, `/kitchen`, and `/admin/*` remain completely outside `(public)` with their existing layouts, `StaffShell`, authentication, and RBAC intact.

---

## 6. Validation Commands & Actual Results

| Command | Result | Details |
| :--- | :--- | :--- |
| `npx tsc --noEmit` | **Passed** (`exit 0`) | 0 TypeScript errors |
| `npm run lint` | **Passed** (`exit 0`) | 0 ESLint errors or warnings |
| `npm run test:design-system` | **Passed** (`exit 0`) | `5/5` tests passed |
| `npm run test:nav` (`BypassSandbox: true`) | **Passed** (`exit 0`) | `5/5` tests passed |
| `npm run build` (Sandboxed) | **Failed (Environment)** (`exit 1`) | `next/font/google` (`Geist`, `Geist_Mono`) blocked from reaching `fonts.googleapis.com` in offline sandbox |
| `npm run build` (`BypassSandbox: true`) | **Failed (Environment)** (`exit 1`) | Turbopack Windows worker IPC panic on `[project]/src/app/globals.css.css`: `creating new process - node process exited before we could connect to it with exit code: 0` (existing agent-shell environment issue, unrelated to Phase 12.2 code) |

---

## 7. Known Limitations / Unresolved Issues

1. **Client Business Details Pending:** `PUBLIC_BUSINESS_CONFIG` uses empty placeholders for `shortDescription`, `address`, `phone`, `whatsapp.numberDigits`, `openingHours`, and `social` until confirmed by the client.
2. **Turbopack `npm run build` in Agent Shell:** `next build` (Turbopack) hits the pre-existing Windows agent-shell child-process IPC exit on `globals.css.css`; TypeScript (`tsc --noEmit`), ESLint (`npm run lint`), and the test suites all pass cleanly. Running `npm run build` in a native Windows terminal outside the agent environment is recommended to confirm the production bundle when needed.
