# Phase 13 — Little Canada Contact Page Redesign & Google Maps Fix

**Completion Date:** December 23, 2026  
**Project Directory:** `C:\Users\biniy\Desktop\Dev\Little-Canada`

---

## 1. Root Cause of Top-Left Blank Google Map Tiles on Mobile & Tablet

Both the Homepage Visit Us section and `/contact` rendered raw `<iframe>` elements pointing to the free `maps.google.com/maps?q=9.000594,38.8060824&z=17&output=embed` endpoint with `loading="lazy"` directly in SSR HTML. Additionally, `/contact` still had a `mix-blend-multiply` overlay and CSS `filter` on top of the iframe.

Under mobile/tablet layout changes and viewport resizing, Google's legacy `output=embed` map can initialize its internal tile canvas at the browser's default small iframe size (~`300×150`) before final container dimensions settle (or fail to reflow tiles after a viewport resize), leaving map tiles stuck in the top-left corner with blank pale space filling the rest of the container.

---

## 2. Shared Fix Applied (`GoogleMapEmbed`)

Created `src/features/public-site/components/google-map-embed.tsx` (`"use client"`) and reused it in **both** locations:
- **Homepage Visit Us:** `src/features/public-site/components/contact-hours-section.tsx` (`h-[300px] sm:h-[360px] lg:h-[440px] w-full`)
- **Contact Page:** `src/app/(public)/contact/page.tsx` (`h-[300px] sm:h-[380px] lg:h-[460px] w-full`)

Key guarantees:
- Measures the container with `ResizeObserver` and mounts the `<iframe>` **only after** `width > 0 && height > 0`, ensuring Google Maps never initializes at a default `300×150` top-left size.
- Remounts the `<iframe>` (debounced `200ms`, quantized to `32px` buckets) when real container dimensions change (e.g., phone rotation or responsive viewport toggle) so tiles always redraw edge-to-edge.
- Explicit `width="100%"`, `height="100%"`, `position: absolute`, `inset: 0`, `display: block`, `border: 0`, and `touch-auto` — zero transforms, filters, overlays, or `pointer-events: none`.
- Removed `loading="lazy"` on the iframe itself so tiles paint immediately once measured.
- Preserves the exact Little Canada destination (`https://maps.app.goo.gl/59ZJbXs3Z1sMoLa27` / `9.000594, 38.8060824`).

---

## 3. Files Created and Modified

### Created
- `src/features/public-site/components/google-map-embed.tsx`

### Modified
- `src/features/public-site/components/contact-hours-section.tsx`
- `src/app/(public)/contact/page.tsx`
- `docs/phase-13-contact-page-redesign.md`

---

## 4. Validation Results

| Check | Result | Details |
| :--- | :--- | :--- |
| `npx tsc --noEmit` | **Passed** (`exit 0`) | 0 TypeScript errors |
| `npm run lint` | **Passed** (`exit 0`) | 0 ESLint errors, 0 warnings |
| `npm run test:design-system` | **Passed** (`exit 0`) | `5/5` tests passed |
| `npm run test:menu-ui` | **Passed** (`exit 0`) | `4/4` tests passed |
| Live SSR Check (`/` and `/contact`) | **Passed** (`200`) | Both routes return HTTP `200 OK` |
| Live Chrome CDP (`127.0.0.1:9222`) | **Unavailable** | `Unable to connect to the remote server` — visual tile check across `360px`–`1440px` should be confirmed in your browser |
