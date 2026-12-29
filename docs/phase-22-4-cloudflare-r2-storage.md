# Phase 22.4 — Cloudflare R2 Product Image Storage Integration

**Date:** 2026-12-29  
**References:**
- `docs/phase-22-media-architecture-audit.md`
- `docs/phase-22-2-static-asset-optimization.md`
- `docs/phase-22-3-product-image-lifecycle-cleanup.md`

**Scope:** `ST-1b` — environment-aware storage adapter supporting Cloudflare R2 in production and local filesystem storage in development, with zero new dependencies.  
**Status:** **Code implementation complete & mock-tested.** Real Cloudflare R2 bucket/domain provisioning and live upload testing are **NOT yet configured**.

---

## 1. Initial Runtime & Deployment Inspection

- No Cloudflare Workers deployment adapter (`wrangler.toml`, `wrangler.jsonc`, `open-next.config.ts`, or `@opennextjs/cloudflare`) is currently installed in the repository.
- Server-only `R2_*` environment variables (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`) were already validated in `src/lib/config/env.ts` and listed in `.env.example`.
- Because no R2 Worker binding exists yet, the adapter uses Cloudflare R2's **S3-compatible HTTPS API** signed with **pure Web Crypto (`crypto.subtle`) AWS SigV4 + `fetch`** — zero AWS SDK dependency, minimal bundle impact, and compatible with both Cloudflare Workers (within the 10 ms CPU budget) and Node.js 20+.

---

## 2. Storage Adapter Architecture

| File | Responsibility |
|---|---|
| `src/features/menu/storage/product-image-storage.ts` | Shared `ProductImageStorageAdapter` interface, URL classifier (`classifyProductImageUrl`), environment-aware factory (`getProductImageStorage`) |
| `src/features/menu/storage/local-product-image-storage.ts` | Local filesystem adapter (`/uploads/products/<uuid>.<ext>`), strict path-traversal validation |
| `src/features/menu/storage/r2-product-image-storage.ts` | Zero-dependency Cloudflare R2 adapter (SigV4 `PUT`/`DELETE`, strict `products/<filename>` validation, `public, max-age=31536000, immutable`) |
| `src/features/menu/upload.ts` | Validates MIME allowlist, size limit (5 MB), and 12-byte magic bytes, then delegates persistence to `getProductImageStorage()` |
| `src/features/menu/product-image-cleanup.ts` | Extended reference-checked cleanup to handle **both** local and R2-managed URLs after DB commits |

### Environment Selection Rules
- **Development / Test (`NODE_ENV !== "production"`):** Uses local filesystem storage (`/uploads/products/...`).
- **Production (`NODE_ENV === "production"`):** Requires all 5 `R2_*` env vars and uses Cloudflare R2. **Never silently falls back to local disk** — throws a clear `AppError` (`500` if unconfigured, `503`/`502` if R2 is unavailable).

---

## 3. Upload & Compression Decision

- **Server-side `sharp` is NOT used** in the upload route because native Node.js addons cannot run inside Cloudflare Workers and exceed the 10 ms CPU budget.
- Validated original image bytes are uploaded directly with `Cache-Control: public, max-age=31536000, immutable` and unique UUID object keys under `products/`.
- **Deferred recommendation:** Add lightweight **browser-side WebP conversion** (`canvas.toBlob("image/webp", 0.8)`) before upload while keeping independent server-side MIME + magic-byte validation.

---

## 4. URL Compatibility & Safe Cleanup

All three image URL categories continue to work without rewriting DB records:
1. Existing local URLs: `/uploads/products/<filename>`
2. New R2 URLs: `<R2_PUBLIC_URL>/products/<filename>`
3. Existing external `https://` / `http://` URLs (never treated as managed, never deleted)

### R2 Cleanup Safeguards
- Validates strict prefix `<R2_PUBLIC_URL>/products/<filename>` (rejects traversal `..`, nested paths, backslashes, null bytes, query strings, fragments, and other prefixes).
- Checks `prisma.product.count({ where: { imageUrl } }) === 0` after the DB update/delete commits.
- Treats HTTP `404` as harmless (`{ status: "missing" }`).
- Catches and logs errors safely without rolling back successful DB mutations.
- **Known limitations:**
  - Narrow TOCTOU race between reference count check and delete call if two admins concurrently assign the exact same URL (no schema change allowed).
  - Abandoned uploads (admin uploads an image in the modal then clicks **Cancel**) are not staged/auto-deleted in this phase.

---

## 5. Verification & Test Results

| Check | Command | Result |
|---|---|---|
| Prisma validation | `npx prisma validate` | **Passed** |
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Phase 22.4 R2 adapter tests | `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/phase-22-4-r2-storage.test.ts` | **Passed** (mocked R2 fetch — no real bucket) |
| Phase 22.3 local cleanup tests | `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/phase-22-3-product-image-cleanup.test.ts` | **Passed** (4/4) |
| Menu backend regression | `npm run test:menu` | **Passed** (5/5) |
| Menu UI regression | `npm run test:menu-ui` | **Passed** (4/4) |
| Orders UI regression | `npm run test:orders-ui` | **Passed** (6/6) |

*Note:* Production R2 uploads/deletes have **not** been tested against a real Cloudflare R2 bucket yet.

---

## 6. Manual Cloudflare Setup Still Required Before Production

1. Create a Cloudflare R2 bucket (e.g., `little-canada-media`).
2. Enable public read access via a custom domain (e.g., `https://media.yourdomain.com`) or R2 public dev URL.
3. Generate an R2 API token scoped **only** to that bucket with Object Read & Write permissions.
4. Configure the 5 server-only environment variables in your production deployment secrets:
   - `R2_ACCOUNT_ID`
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_BUCKET_NAME`
   - `R2_PUBLIC_URL`
5. Set up the Cloudflare Workers Next.js deployment adapter (`@opennextjs/cloudflare` + `wrangler.toml`) when ready to deploy.
6. Test one real upload, replace, and delete against the live bucket before launch.
