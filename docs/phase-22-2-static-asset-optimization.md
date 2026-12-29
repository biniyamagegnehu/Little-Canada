# Phase 22.2 — Static Asset Cleanup & Image Optimization

**Date:** 2026-12-29  
**Reference:** `docs/phase-22-media-architecture-audit.md`  
**Scope:** `ST-2` only — remove verified unused/orphan/duplicate static assets and optimize `little-canada-exterior.webp`.  
**Constraints respected:** No Prisma schema/migration changes, no DB record changes, no deletions of DB-referenced product images, no dependency installations, no env changes, no upload/deletion API changes, no Git operations.

---

## 1. Files Deleted & Exact Reasons

| Deleted File | Bytes | Reason |
|---|---:|---|
| `public/next.svg` | 1,375 | Next.js starter template SVG; 0 references in `src/`, config, or DB |
| `public/globe.svg` | 1,035 | Next.js starter template SVG; 0 references |
| `public/file.svg` | 391 | Next.js starter template SVG; 0 references |
| `public/window.svg` | 385 | Next.js starter template SVG; 0 references |
| `public/vercel.svg` | 128 | Next.js starter template SVG; 0 references |
| `public/uploads/products/0ad45ccc-771e-4925-821b-16fdea242b1a.webp` | 44,588 | Re-verified 0 references in live DB `products.imageUrl` and `src/` (byte-identical to `df5d4b2e-...webp` used by `Burger 5`) |
| `public/images/brand/little-canada-contact-banner.webp` | 54,226 | Exact SHA-256 duplicate (`3411A564E7F9565C`, 382×510) of canonical `public/images/gallery/toronto-montreal-wall.webp` |
| `public/images/about/little-canada-counter.webp` | 29,798 | Exact SHA-256 duplicate (`CB813E775E45A3EC`, 382×510) of canonical `public/images/gallery/cafe-interior-counter.webp` |

---

## 2. Duplicate References Consolidated

| Pair | Canonical Asset Path | Updated File |
|---|---|---|
| **Pair 1** (`3411A564E7F9565C`) | `/images/gallery/toronto-montreal-wall.webp` | `src/app/(public)/contact/page.tsx` (`CONTACT_HERO_IMAGE`) |
| **Pair 2** (`CB813E775E45A3EC`) | `/images/gallery/cafe-interior-counter.webp` | `src/features/public-site/components/about-preview-section.tsx` (`ABOUT_PREVIEW_IMAGES.counter`) |

Post-cleanup search confirmed **zero** remaining references to deleted paths in `src/`.

---

## 3. Exterior Image Optimization (`sharp`, already installed)

- **Target:** `public/images/brand/little-canada-exterior.webp`
- **Tool used:** Installed `node_modules/sharp` (no new dependencies installed)
- **Dimensions preserved:** `382 × 510` (exact match, same aspect ratio)
- **Original size:** `204,656` bytes (**199.9 KB**)
- **Optimized size (`quality: 80, effort: 6`):** `27,804` bytes (**27.2 KB**)
- **Size reduction:** `176,852` bytes (**86.4% smaller**)
- **Visual comparison:** Visually inspected original and optimized images side-by-side; signage (`Little Canada Burger & Pizza`), Canadian flags, colors, sky, turf, and seating remain sharp and indistinguishable without noticeable artifacts or color shifts.

---

## 4. Total Disk Space Reclaimed

| Category | Bytes Reclaimed | KB |
|---|---:|---:|
| 5 unused starter SVGs | 3,314 | 3.2 |
| 1 verified orphaned product upload | 44,588 | 43.5 |
| Duplicate Pair 1 | 54,226 | 53.0 |
| Duplicate Pair 2 | 29,798 | 29.1 |
| Exterior WebP re-encoding | 176,852 | 172.7 |
| **Total Reclaimed** | **308,778** | **301.5 KB** |

---

## 5. Assets Intentionally Preserved

- `public/uploads/products/b651f272-b2c9-425d-9685-b9a7a0cde262.webp` (`Burger 2`)
- `public/uploads/products/eb690fb0-e2ee-4fda-9221-3dd40506d2e9.webp` (`Burger 3` — duplicate pair #3, DB-referenced)
- `public/uploads/products/4d96f123-c9c8-48bb-81ac-2001112cd18a.webp` (`Burger 4` — duplicate pair #3, DB-referenced)
- `public/uploads/products/df5d4b2e-26a4-4dad-9f9f-be848d096772.webp` (`Burger 5` — duplicate pair #4, DB-referenced)
- All other active `public/images/{brand,about,gallery}/*.webp` files.

---

## 6. Verification & Test Results

| Check | Command | Result |
|---|---|---|
| Dangling reference search | `Select-String` across `src/` | **Passed** (0 matches) |
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Menu UI | `npm run test:menu-ui` | **Passed** (4/4) |
| Orders UI | `npm run test:orders-ui` | **Passed** (6/6) |

*Note:* Production `npm run build` was not run in this stage. Actual runtime page-load savings for the optimized homepage exterior image require production browser profiling.

---

## 7. Remaining Concerns / Next Stages

- **Stage 3 (`ST-1a`):** Implement reference-checked orphan file deletion when product images are replaced or deleted.
- **Stage 4 (`ST-1b`):** Optional Cloudflare R2 adapter (if deploying to ephemeral hosting) + upload-time WebP compression.
- Duplicate DB product uploads (`Burger 3` and `Burger 4`) remain untouched until DB deduplication is explicitly approved.
