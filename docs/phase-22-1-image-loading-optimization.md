# Phase 22.1 — Frontend Image Loading Optimization

**Date:** 2026-12-29  
**Reference:** `docs/phase-22-media-architecture-audit.md`  
**Scope:** Stage 1 (`FE-2`) — lazy loading and asynchronous decoding on below-the-fold `<img>` elements only.  
**Constraints respected:** No Prisma schema/migration changes, no DB record changes, no image deletions/moves, no dependency installs, no R2 integration, no env changes, no `next.config.ts` changes, no QR code changes, no Git operations.

---

## 1. Components Inspected & Final Status

| Component | Change Applied | Reason |
|---|---|---|
| `src/features/public-site/components/public-menu-browser.tsx` | Added `decoding="async"` (preserved existing `loading="lazy"`) | Product cards in scrollable public `/menu` list |
| `src/features/orders/components/customer-order-experience.tsx` | Added `loading="lazy"` and `decoding="async"` | Product thumbnails in QR ordering list (previously eager) |
| `src/features/orders/components/product-detail-sheet.tsx` | Added `decoding="async"` | Modal image rendered on user tap |
| `src/features/menu/components/product-manager.tsx` | Added `loading="lazy"` and `decoding="async"` to desktop table and mobile card thumbnails | Below-the-fold admin product list thumbnails |
| `src/features/menu/components/product-manager.tsx` (modal preview) | **Intentionally unchanged** | Single immediate preview of the just-uploaded image inside modal |
| `src/features/public-site/components/featured-menu-carousel.tsx` | Added `decoding="async"` (preserved existing `loading="lazy"`) | External URL fallback in horizontal carousel |
| `src/features/public-site/components/hero-video-section.tsx` | **Intentionally unchanged** | Above-the-fold YouTube poster fallback; must stay eager |
| `src/features/tables/components/table-qr-dialog.tsx` | **Intentionally unchanged** | Client-generated PNG `data:` URL; `<img>` is appropriate |

---

## 2. Preserved Behavior

- Image URLs, source selection, and fallback logic unchanged.
- Responsive layouts, aspect ratios, dimensions, and CSS classes unchanged (no layout shift risk).
- Arbitrary external image URLs are not forced through `next/image`.
- Dynamic server-side image optimization not added.

---

## 3. Verification & Test Results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Menu UI | `npm run test:menu-ui` | **Passed** (4/4) |
| Orders UI | `npm run test:orders-ui` | **Passed** (6/6) |

---

## 4. Next Steps (Not Implemented Here)

- Stage 2 (`ST-2`): Static asset cleanup (unused starter SVGs, orphaned upload `0ad45ccc-...webp`, duplicate pair consolidation).
- Stage 3 (`ST-1a`): Reference-checked orphan file deletion on product image replacement/deletion.
- Stage 4 (`ST-1b`): Optional Cloudflare R2 adapter + upload-time compression.
