# Phase 22.3 — Safe Product Image Lifecycle Cleanup

**Date:** 2026-12-29  
**References:** `docs/phase-22-media-architecture-audit.md`, `docs/phase-22-2-static-asset-optimization.md`  
**Scope:** `ST-1a` only — reference-checked local product image deletion after successful DB replacement or product deletion.  
**Constraints respected:** No Prisma schema/migration changes, no image URL format changes, no new dependencies, no Cloudflare R2/external storage, no upload-on-selection UI changes, no Git operations.

---

## 1. Files Inspected & Modified

### Inspected
- `src/features/menu/service.ts` (`updateProduct`, `deleteProduct`)
- `src/features/menu/upload.ts`

### Created
- `src/features/menu/product-image-cleanup.ts`
- `tests/phase-22-3-product-image-cleanup.test.ts`
- `docs/phase-22-3-product-image-lifecycle-cleanup.md`

### Modified
- `src/features/menu/service.ts`

---

## 2. Cleanup Helper Design (`src/features/menu/product-image-cleanup.ts`)

### Path Validation (`resolveManagedProductImagePath`)
1. Rejects `null`, empty, or whitespace-only URLs.
2. Rejects query strings (`?`), fragments (`#`), backslashes (`\\`), null bytes (`\0`), and traversal segments (`..`).
3. Accepts only URLs starting strictly with `/uploads/products/`.
4. Extracts the filename, rejects nested subdirectories (`/`), and verifies filename matches `/^[A-Za-z0-9._-]+$/`.
5. Resolves both root and target paths and confirms `resolvedTarget.startsWith(resolvedRoot + path.sep)`.

### Reference-Checked Deletion (`cleanupUnreferencedProductImage`)
1. Skips empty, unmanaged (HTTP/HTTPS), or invalid paths without touching the filesystem.
2. Counts remaining `Product` rows with the exact `imageUrl` (`prismaClient.product.count({ where: { imageUrl: oldImageUrl } })`).
3. If `count > 0`, leaves the file intact (`{ status: "referenced", count }`).
4. Otherwise calls `unlink(resolvedPath)`.
5. Treats `ENOENT` (already missing) as harmless (`{ status: "missing" }`).
6. Catches and safely logs DB/filesystem errors without throwing so committed DB operations are never rolled back.

---

## 3. Replacement & Deletion Workflows (`src/features/menu/service.ts`)

- **`updateProduct()`:** Reads `existing.imageUrl` inside the transaction, commits the DB update first, then calls `cleanupUnreferencedProductImage(previousImageUrl)` **only if** `input.imageUrl !== undefined`, `previousImageUrl` exists, and `previousImageUrl !== dto.imageUrl`.
- **`deleteProduct()`:** Reads `existing.imageUrl` inside the transaction, deletes the product row only after historical-order protection passes, commits the transaction, then calls `cleanupUnreferencedProductImage(previousImageUrl)`.
- Existing API response contracts, RBAC, and validation remain unchanged.

---

## 4. Concurrency Considerations & Limitations

- Filesystem deletion always happens **outside** the Prisma transaction so DB locks/connections are never held during disk I/O and failed DB updates/deletes never remove files.
- **Known limitation:** Without a dedicated image-reference table or distributed lock (excluded by the no-schema-change constraint), a narrow TOCTOU window exists between `product.count()` and `unlink()` if another admin concurrently assigns the exact same URL. This is acceptable for single-admin restaurant operations; conservative failure handling preserves files on DB errors.

---

## 5. Verification & Test Results

| Check | Command | Result |
|---|---|---|
| Prisma validation | `npx prisma validate` | **Passed** |
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Phase 22.3 cleanup tests | `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/phase-22-3-product-image-cleanup.test.ts` | **Passed** (4/4 — isolated temp dir) |
| Menu backend regression | `npm run test:menu` | **Passed** (5/5) |
| Menu UI regression | `npm run test:menu-ui` | **Passed** (4/4) |
| Orders UI regression | `npm run test:orders-ui` | **Passed** (6/6) |

### Test Matrix Covered
- Replace product image → old unreferenced file deleted, new file kept.
- Delete product → unreferenced file deleted.
- Shared image → file preserved when another product references it; deleted once last reference is removed.
- External `https://` / `http://` URLs → skipped, never deleted.
- `null` / empty / whitespace URL → skipped, no fs operation.
- Path traversal (`..`, `\\`, subdirs, query strings) → rejected, no file deleted.
- Already-missing file → harmless `{ status: "missing" }`.
- DB update failure → old image remains.
- DB delete failure → old image remains.
- Filesystem `unlink` failure → DB operation still succeeds and logs safely.
- Same old and new URL → image remains untouched.

---

## 6. Deferred Work

- **Stage 4 (`ST-1b`):** Cloudflare R2 object storage adapter (when deploying to ephemeral hosting) and optional upload-time WebP compression.
- Abandoned uploads (admin uploads an image inside modal then clicks **Cancel**) are not cleaned up in this stage.
