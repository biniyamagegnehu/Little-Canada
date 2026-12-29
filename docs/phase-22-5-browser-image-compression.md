# Phase 22.5 — Browser-Side WebP Compression & Upload Optimization

**Date:** 2026-12-29  
**References:**
- `docs/phase-22-media-architecture-audit.md`
- `docs/phase-22-2-static-asset-optimization.md`
- `docs/phase-22-3-product-image-lifecycle-cleanup.md`
- `docs/phase-22-4-cloudflare-r2-storage.md`

**Scope:** Browser-side image compression and WebP conversion before uploading to `POST /api/admin/uploads/product-image`.  
**Constraints respected:** Zero new dependencies, no server-side `sharp`, no Prisma/DB changes, no R2 signing changes, no UI redesign, no Git operations.

---

## 1. Files Inspected, Created, & Modified

### Inspected
- `src/features/menu/components/product-manager.tsx` (`handleImageFileChange`)
- `src/features/menu/menu-client.ts` (`uploadProductImage`)
- `src/features/menu/upload.ts`
- `src/features/menu/storage/*`

### Created
- `src/features/menu/image-compression.ts`
- `tests/phase-22-5-image-compression.test.ts`
- `docs/phase-22-5-browser-image-compression.md`

### Modified
- `src/features/menu/components/product-manager.tsx`

---

## 2. Compression Architecture (`src/features/menu/image-compression.ts`)

- **Browser APIs used:** `URL.createObjectURL` / `URL.revokeObjectURL`, `Image`, `HTMLCanvasElement`, `CanvasRenderingContext2D`, `HTMLCanvasElement.toBlob("image/webp", 0.80)`.
- **SSR safety:** Zero top-level `window`, `document`, `URL`, or `Image` access; guards inside browser-only default hooks.
- **Target settings:**
  | Setting | Value | Rationale |
  |---|---|---|
  | Output format | `image/webp` | Strong visual quality at small transfer/storage size |
  | Quality | `0.80` | Balanced photo clarity vs. byte size |
  | Max width / height | `1600 × 1600 px` | Crisp on retina mobile/desktop without oversized canvas RAM |
  | Aspect ratio | Preserved | Uses `Math.min(1, maxWidth/w, maxHeight/h)` |
  | Upscaling | Never | Scale clamped at `<= 1` |
  | Transparency | Preserved | Clears canvas without filling a solid background |
  | Small WebP skip threshold | `150 KB` | Avoids unnecessary lossy re-encoding of already-optimized WebPs |

### Fallback & Format Safety
- **GIF (`image/gif`):** Preserved untouched so animated GIFs are never flattened into a static frame.
- **Small WebP (`<= 150 KB`):** Returned untouched (`reason: "already_small_webp"`).
- **Compressed output larger than original:** Keeps the original validated file (`reason: "kept_original_smaller"`).
- **Decode failure / missing WebP encoder / mislabeled MIME (`blob.type !== "image/webp"`) / empty blob:** Throws a descriptive error; **no invalid or mislabeled file is uploaded**.
- **Resource cleanup:** Always calls `decoded.release()` (`URL.revokeObjectURL`) in `finally`.

---

## 3. UI Integration (`src/features/menu/components/product-manager.tsx`)

- Kept upload-on-selection, image preview, Remove button, and modal layout unchanged.
- Runs `compressProductImageForUpload(file)` before `uploadProductImage(fileToUpload)`.
- Shows lightweight `"Optimizing image..."` status while compressing, then `"Uploading image..."` while uploading.
- Disables file input, Remove button, Cancel button, Close button, and Submit button while compressing or uploading.
- Uses a sequence counter (`imageUploadSeqRef`) incremented on `resetForm()` so closing/canceling the modal safely ignores stale in-flight compression or upload results.
- Displays compression or upload errors inline in the existing `imageUploadError` alert.

---

## 4. Server-Side Validation Preserved

All protections in `src/features/menu/upload.ts` and `POST /api/admin/uploads/product-image` remain untouched:
- ADMIN-only authorization & same-origin CSRF check.
- MIME allowlist (`JPEG`, `PNG`, `WebP`, `GIF`).
- 5 MB upload size limit.
- 12-byte magic-byte file signature check.
- Unique UUID keys & environment-aware local/R2 storage adapters.

---

## 5. Verification & Test Results

| Check | Command | Result |
|---|---|---|
| Prisma validation | `npx prisma validate` | **Passed** |
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Phase 22.5 compression tests | `npx tsx --test tests/phase-22-5-image-compression.test.ts` | **Passed** (5/5 — mocked decode/encode DI hooks) |
| Menu UI regression | `npm run test:menu-ui` | **Passed** (4/4) |
| Orders UI regression | `npm run test:orders-ui` | **Passed** (6/6) |

*Note:* Compression unit tests used deterministic dependency-injected decode/encode mocks inside `node:test`. Real browser Canvas WebP encoding and before/after sample byte sizes should be spot-checked manually when uploading a JPEG/PNG in `/admin/menu/products`. Production `npm run build` was not run in this stage.

---

## 6. Remaining Limitations

- Animated GIFs are uploaded unchanged (not converted).
- Live browser spot-check recommended for Safari/Firefox/Chrome Canvas WebP encoding and real compression ratios on phone camera photos.
- Abandoned uploads (uploading in modal then clicking Cancel) are still not staged/auto-deleted.
