# Phase 22 — Media & Static Asset Architecture Audit

**Date:** 2026-12-29  
**Project Directory:** `C:\Users\biniy\Desktop\Dev\Little-Canada`  
**Audit Mode:** Strictly READ-ONLY (no code changes, no file moves/deletions, no installs, no env changes, no Git operations)  
**References:**
- `docs/performance-optimization-audit.md`
- `docs/phase-19-critical-resource-optimization.md`
- `docs/phase-20-application-performance-optimization.md`
- `docs/phase-21-database-index-and-cleanup.md`

---

## 1. Existing Image Architecture

- **Static brand, about, and gallery images** live in `public/images/{brand,about,gallery}/*.webp` and are already rendered via `next/image`.
- **Product images** support either:
  1. Locally uploaded files saved under `public/uploads/products/<uuid>.<ext>` (served as `/uploads/products/<uuid>.<ext>`).
  2. External `https://` URLs stored directly in `products.imageUrl` (e.g., `Burger 1` in the dev DB currently references `https://img.magnific.com/...`).
- **QR codes** in `TableQrDialog` are rendered as client-generated data URLs via `<img>`.
- **`next.config.ts`** has **no** `images` configuration (no `remotePatterns`, no `unoptimized` flag).

---

## 2. Product Image Upload Lifecycle (Verified From Code)

Traced end-to-end across `src/features/menu/menu-client.ts`, `src/app/api/admin/uploads/product-image/route.ts`, `src/features/menu/upload.ts`, `src/features/menu/service.ts`, and `src/features/menu/components/product-manager.tsx`:

| Stage | Verified Implementation |
|---|---|
| **API route** | `POST /api/admin/uploads/product-image` |
| **Security guards** | `assertSameOrigin(request)` + `requireRequestRole(request, ROLE_POLICIES.MENU_MANAGEMENT)` (ADMIN-only) |
| **Accepted MIME types** | `image/jpeg`, `image/png`, `image/webp`, `image/gif` |
| **Max upload size** | `5 MB` (`5 * 1024 * 1024` bytes) |
| **Validation** | MIME allowlist + non-empty check + size limit + 12-byte magic-byte signature verification |
| **Compression / resizing** | **None** — raw uploaded buffer is written verbatim to disk |
| **File naming** | `${randomUUID()}.${ext}` (extension derived from validated MIME type) |
| **Storage directory** | `path.join(process.cwd(), "public", "uploads", "products")` |
| **Database field** | `Product.imageUrl` (`String?`, nullable) |
| **Return value** | `{ imageUrl: "/uploads/products/<uuid>.<ext>" }` (HTTP `201`) |
| **On image replacement** | `updateProduct()` overwrites `Product.imageUrl` only — **old file is NOT deleted** |
| **On product deletion** | `deleteProduct()` deletes the DB row only — **uploaded file is NOT deleted** |
| **On abandoned upload** | If an admin uploads an image in the modal and clicks **Cancel**, **file remains on disk forever** |
| **Content deduplication** | None — uploading the same image twice writes two UUID files (verified in DB/disk below) |
| **Redeployment durability** | **NOT durable on ephemeral filesystems** (serverless hosts, containers without persistent volumes, Cloudflare Workers) |

---

## 3. Image Storage Findings

- All uploaded files currently on disk are relatively small WebP files (`34.4 KB – 43.5 KB`, `375×510` to `440×510`), likely pre-converted before upload.
- However, the upload endpoint permits up to **5 MB** per image with zero resizing/compression — a single unoptimized mobile camera photo uploaded by staff will consume 5 MB of disk and download slowly for every menu visitor.
- Because files are written to `public/uploads/products/`, **any ephemeral container redeploy wipes all uploaded product images** unless backed by a persistent volume or object storage.
- Next.js production servers are also not guaranteed to serve newly written files inside `public/` reliably across all hosting providers/build modes (some hosts serve `public/` strictly from the static build artifact).

---

## 4. Image Rendering Findings

### Already Using `next/image` (Good Baseline)
- `src/app/(public)/about/page.tsx`
- `src/app/(public)/contact/page.tsx` (2 images)
- `src/features/public-site/components/about-preview-section.tsx`
- `src/features/public-site/components/welcome-section.tsx`
- `src/features/public-site/components/gallery-grid.tsx` (2 usages)
- `src/features/public-site/components/gallery-preview-section.tsx` (2 usages)
- `src/features/public-site/components/featured-menu-carousel.tsx` (local images, `loading="lazy"`, explicit `sizes`)
- `src/features/public-site/components/hero-video-section.tsx` (local poster, `priority`, `sizes="100vw"`)

### Raw HTML `<img>` Usage (9 occurrences across 6 files)

| File | Line | Context | Current Attrs | Should Convert to `next/image`? |
|---|---:|---|---|---|
| `src/features/public-site/components/public-menu-browser.tsx` | 186 | Public `/menu` product card | `loading="lazy"` | **No** while arbitrary external URLs are allowed without `remotePatterns` — instead add `decoding="async"` and keep pre-compressed images. |
| `src/features/orders/components/customer-order-experience.tsx` | 584 | QR ordering menu list thumbnail | **None** (eager!) | **No** (arbitrary external URLs) — **add `loading="lazy"` and `decoding="async"` immediately.** |
| `src/features/orders/components/product-detail-sheet.tsx` | 86 | Product detail modal (opened on tap) | None | Add `decoding="async"` (modal only mounts on user interaction). |
| `src/features/menu/components/product-manager.tsx` | 438 | Admin desktop table thumbnail | None | **No** (admin-only, tiny 40×40) — add `loading="lazy"` and `decoding="async"`. |
| `src/features/menu/components/product-manager.tsx` | 542 | Admin mobile card thumbnail | None | **No** (admin-only, 56×56) — add `loading="lazy"` and `decoding="async"`. |
| `src/features/menu/components/product-manager.tsx` | 837 | Admin modal upload preview | None | **No** (single preview inside modal). |
| `src/features/public-site/components/featured-menu-carousel.tsx` | 238 | External URL fallback in carousel | `loading="lazy"` | **No** (fallback for arbitrary external hostnames); add `decoding="async"`. |
| `src/features/public-site/components/hero-video-section.tsx` | 209 | YouTube poster fallback (above fold) | None | **No** (external YouTube URL, above the fold — keep eager). |
| `src/features/tables/components/table-qr-dialog.tsx` | 96 | QR code PNG data URL | None | **No** (`data:` URL — `<img>` is correct). |

> **Low-resource CPU note:** On low-resource Node.js hosting, dynamic on-the-fly `next/image` optimization for arbitrary user-uploaded product photos increases server CPU and memory usage. Pre-compressing uploads once at upload time (or serving from CDN/R2) is safer and cheaper than resizing on every first visitor request.

---

## 5. Static Asset Inventory (`public/` — 25 files total)

### Verified In Use (`public/images/`)

| Path | Bytes | Size (KB) | Dimensions | SHA-256 (prefix) | Status |
|---|---:|---:|---|---|---|
| `public/images/brand/little-canada-exterior.webp` | 204,656 | 199.9 | 382×510 | `CB0DEE743408B583` | **Confirmed in use** (`welcome-section.tsx`) — *note: disproportionately large file size for 382×510* |
| `public/images/brand/little-canada-seating.webp` | 55,194 | 53.9 | 382×510 | `2C521DDBE8C11748` | **Confirmed in use** (`welcome-section.tsx`) |
| `public/images/brand/little-canada-interior.webp` | 48,276 | 47.1 | 382×510 | `D5E60F9E42BC1F9B` | **Confirmed in use** (`welcome-section.tsx`) |
| `public/images/brand/little-canada-contact-banner.webp` | 54,226 | 53.0 | 382×510 | `3411A564E7F9565C` | **Confirmed in use** (`contact/page.tsx`) — **Duplicate pair #1** |
| `public/images/gallery/toronto-montreal-wall.webp` | 54,226 | 53.0 | 382×510 | `3411A564E7F9565C` | **Confirmed in use** (`public-gallery.ts`) — **Duplicate pair #1** |
| `public/images/about/little-canada-counter.webp` | 29,798 | 29.1 | 382×510 | `CB813E775E45A3EC` | **Confirmed in use** (`about-preview-section.tsx`) — **Duplicate pair #2** |
| `public/images/gallery/cafe-interior-counter.webp` | 29,798 | 29.1 | 382×510 | `CB813E775E45A3EC` | **Confirmed in use** (`public-gallery.ts`) — **Duplicate pair #2** |
| `public/images/about/little-canada-patio.webp` | 33,154 | 32.4 | 287×510 | `5CF0F56E485B8970` | **Confirmed in use** (`about-preview-section.tsx`) |
| `public/images/about/little-canada-pizza-table.webp` | 29,738 | 29.0 | 382×510 | `CAC3AA3B9EC5C19E` | **Confirmed in use** (`about-preview-section.tsx`) |
| `public/images/gallery/little-canada-courtyard.webp` | 29,584 | 28.9 | 382×510 | `46FCF9E873B6C25B` | **Confirmed in use** (`public-gallery.ts`, `contact/page.tsx`) |
| `public/images/gallery/double-burger-bites.webp` | 31,896 | 31.1 | 375×510 | `589346EF96F4098A` | **Confirmed in use** (`public-gallery.ts`) |
| `public/images/gallery/supreme-pizza-closeup.webp` | 41,576 | 40.6 | 440×510 | `84481FA5B8115B01` | **Confirmed in use** (`public-gallery.ts`) |
| `public/images/gallery/ice-cream-sundae.webp` | 17,440 | 17.0 | 382×510 | `F910ED39F3C1600B` | **Confirmed in use** (`public-gallery.ts`) |
| `public/images/gallery/pizza-platter-sauces.webp` | 24,536 | 24.0 | 287×510 | `DDDB543B826CEA1D` | **Confirmed in use** (`public-gallery.ts`) |
| `public/images/gallery/little-canada-flag-entrance.webp` | 46,182 | 45.1 | 382×510 | `941B3EDD0E154121` | **Confirmed in use** (`public-gallery.ts`) |

### Product Uploads (`public/uploads/products/` — Cross-Checked With Live DB)

| Path | Bytes | Size (KB) | Dimensions | SHA-256 (prefix) | DB Reference Status |
|---|---:|---:|---|---|---|
| `b651f272-b2c9-425d-9685-b9a7a0cde262.webp` | 35,204 | 34.4 | 375×510 | `90C9BA859F7E0A2E` | **Confirmed in use** (`Burger 2`) |
| `eb690fb0-e2ee-4fda-9221-3dd40506d2e9.webp` | 40,706 | 39.8 | 382×510 | `E143DC190939C6D2` | **Confirmed in use** (`Burger 3`) — **Duplicate pair #3** |
| `4d96f123-c9c8-48bb-81ac-2001112cd18a.webp` | 40,706 | 39.8 | 382×510 | `E143DC190939C6D2` | **Confirmed in use** (`Burger 4`) — **Duplicate pair #3** |
| `df5d4b2e-26a4-4dad-9f9f-be848d096772.webp` | 44,588 | 43.5 | 440×510 | `EC6F2D8A30F7725D` | **Confirmed in use** (`Burger 5`) — **Duplicate pair #4** |
| `0ad45ccc-771e-4925-821b-16fdea242b1a.webp` | 44,588 | 43.5 | 440×510 | `EC6F2D8A30F7725D` | **Appears unused / Orphaned** — **Duplicate pair #4** |

### Starter Template SVGs (`public/`)

| Path | Bytes | Status |
|---|---:|---|
| `public/next.svg` | 1,375 | **Appears unused** (0 references in `src/`) |
| `public/globe.svg` | 1,035 | **Appears unused** (0 references in `src/`) |
| `public/file.svg` | 391 | **Appears unused** (0 references in `src/`) |
| `public/window.svg` | 385 | **Appears unused** (0 references in `src/`) |
| `public/vercel.svg` | 128 | **Appears unused** (0 references in `src/`) |

---

## 6. Duplicate & Unused Asset Summary

- **4 verified byte-for-byte duplicate pairs** (confirmed via SHA-256 + pixel dimensions):
  1. `little-canada-contact-banner.webp` == `toronto-montreal-wall.webp` (53.0 KB each — both referenced in code)
  2. `little-canada-counter.webp` == `cafe-interior-counter.webp` (29.1 KB each — both referenced in code)
  3. `eb690fb0-...webp` == `4d96f123-...webp` (39.8 KB each — **both referenced in DB** by `Burger 3` and `Burger 4`)
  4. `df5d4b2e-...webp` == `0ad45ccc-...webp` (43.5 KB each — `df5d4b2e` referenced by `Burger 5`; **`0ad45ccc` is orphaned**)
- **5 unused Next.js starter SVGs:** 3.3 KB total.
- **Total immediately reclaimable static waste (without changing DB product rows):** ~46.8 KB (1 orphaned upload + 5 unused SVGs) plus ~82.1 KB if duplicate pairs #1 and #2 are consolidated to a single canonical path.
- **Largest asset opportunity:** `public/images/brand/little-canada-exterior.webp` is **199.9 KB** for a `382×510` image — roughly 4–6× heavier than sibling `382×510` WebP images (29–54 KB).

---

## 7. Free / Low-Resource Storage Evaluation

| Option | Durability on Free Hosts | Bandwidth / Egress | Complexity | Notes |
|---|---|---|---|---|
| **Local filesystem (`public/uploads/`)** | **Poor** on ephemeral containers/serverless | Served by app server | Minimal | Acceptable **only** for local dev or VPS with persistent disk + reverse proxy. |
| **Cloudflare R2** | **High** (object storage) | Low/no-egress model *(verify current provider pricing & free-tier quotas separately)* | Low–Medium | S3-compatible; **already anticipated** in `src/lib/config/env.ts`. |
| **Other S3-compatible / object storage** | High | Varies *(verify separately)* | Medium | No material advantage over R2 since R2 env vars are already defined. |

### Verified Cloudflare R2 Status
- **Status:** **Prepared in configuration only — NOT implemented.**
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_PUBLIC_URL` are defined as optional Zod-validated env vars in `src/lib/config/env.ts` and listed blank in `.env.example`.
- **Zero** R2/S3 SDK dependencies exist in `package.json`, and `src/features/menu/upload.ts` exclusively calls `node:fs/promises` (`mkdir`, `writeFile`).
- **Migration safety:**
  - Public URLs would be `${R2_PUBLIC_URL}/products/<uuid>.<ext>`.
  - Existing DB URLs (`/uploads/products/...` and external `https://...`) remain untouched during migration; a storage adapter can resolve both old local URLs and new R2 URLs.
  - Deletion/replacement should only delete objects matching the controlled storage prefix and only if no other `Product` row references the same `imageUrl`.
  - If R2 is temporarily unavailable, uploads return a clean `503`/`500` error without mutating `Product.imageUrl`.

---

## 8. Recommended Architecture

1. **Abstract storage behind `src/features/menu/upload.ts`** with a clean adapter pattern:
   - Keep local filesystem adapter for dev/fallback when R2 env vars are unset.
   - Add an R2 adapter (using lightweight signed S3 REST requests or AWS SDK v3 S3 client — minimal footprint) activated automatically when all 5 `R2_*` env vars are configured.
2. **Add safe lifecycle cleanup** in `updateProduct()` (when `imageUrl` changes) and `deleteProduct()` (only after DB delete succeeds, and only if no other product references the same URL).
3. **Improve raw `<img>` loading (`FE-2`)** by adding `loading="lazy"` and `decoding="async"` on below-the-fold product images without forcing CPU-heavy dynamic `next/image` optimization on arbitrary external URLs.
4. **Consolidate duplicate static assets & remove unused starter SVGs (`ST-2`)** after verifying no references remain.

---

## 9. Phased Implementation Plan (For Review Before Coding)

| Stage | Scope | Expected Benefit | Files Likely to Change | DB / Env Changes? | Risks & Required Tests |
|---|---|---|---|---|---|
| **Stage 1 (`FE-2`)** | Add `loading="lazy"` / `decoding="async"` on below-the-fold `<img>` tags in ordering, menu, and admin product views | Faster initial mobile render & lower eager image decode | `customer-order-experience.tsx`, `product-detail-sheet.tsx`, `public-menu-browser.tsx`, `product-manager.tsx`, `featured-menu-carousel.tsx` | **None** | Zero risk; run `tsc`, `lint`, `test:menu-ui`, `test:orders-ui` |
| **Stage 2 (`ST-2`)** | Remove 5 unused starter SVGs, remove confirmed orphaned upload `0ad45ccc-...webp`, consolidate duplicate pairs #1 and #2 to canonical paths, optionally re-encode `little-canada-exterior.webp` | Reclaim ~129 KB immediately + faster homepage exterior load | `public/*`, `contact/page.tsx`, `about-preview-section.tsx` | **None** | Double-check `little-canada-contact-banner.webp` & `little-canada-counter.webp` references; run `tsc`, `lint`, visual check |
| **Stage 3 (`ST-1a`)** | Add safe image replacement/deletion orphan cleanup helper (checking reference count before deleting local managed `/uploads/products/` files) | Prevents ongoing disk orphan buildup | `src/features/menu/upload.ts`, `src/features/menu/service.ts` | **None** | Never delete files referenced by another product or external URLs; add unit/integration test |
| **Stage 4 (`ST-1b`)** | Optional Cloudflare R2 adapter (only when user creates R2 bucket & supplies creds) + optional upload-time resizing/WebP compression | Durable production uploads & major mobile bandwidth savings for large photos | `src/features/menu/upload.ts`, `package.json` (if SDK added) | **Env vars** (`R2_*`) | Requires R2 credentials & separate pricing verification; test mock + live upload/delete |

---

## 10. Risks & Unresolved Questions

1. **Hosting target:** Will production run on a VPS with persistent disk or an ephemeral/serverless host? (If ephemeral, Stage 4 R2 becomes mandatory before launch.)
2. **External URLs:** `Burger 1` uses an external third-party image URL (`img.magnific.com`); should external product image URLs remain allowed, or should all product images be uploaded to managed storage?
3. **Cloudflare R2 quotas/pricing:** Verify current free-tier limits directly on Cloudflare's pricing page before provisioning.
4. **Duplicate DB uploads (`Burger 3` & `Burger 4`):** Both currently reference distinct identical files (`eb690fb0` and `4d96f123`); leave both untouched unless explicitly deduplicating in the database.

---

## Confirmation of Read-Only Constraints

- No application source code was modified.
- No files were deleted, moved, or renamed.
- No dependencies were installed.
- No environment variables were modified.
- No external storage was configured.
- No Git operations were performed.
