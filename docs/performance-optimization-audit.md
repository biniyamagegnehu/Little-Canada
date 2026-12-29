# Little Canada — Comprehensive Application Performance & Resource Optimization Audit

**Audit Date:** 2026-12-29  
**Project Directory:** `C:\Users\biniy\Desktop\Dev\Little-Canada`  
**Audit Mode:** Read-only (no source code, schema, migrations, dependencies, or Git state modified)  
**Target Hosting Profile:** Free or low-resource Node.js + PostgreSQL infrastructure (no Redis or paid infrastructure recommended)

---

## 1. Executive Summary

The Little Canada codebase is cleanly structured: all App Router `page.tsx` and `layout.tsx` files are Server Components, Prisma queries generally use explicit `select` projections, `submitCustomerOrder` batches product lookups without N+1 queries, and the kitchen dashboard already implements visibility-aware incremental polling (`updatedAfter`) with an in-flight guard.

However, the audit identified **one critical production database-connection bug**, several **high-impact database/caching/security-efficiency gaps**, and multiple **medium/low optimizations** that directly affect memory, connection limits, CPU usage, bandwidth, and storage on free/low-resource hosting.

### Top 5 Priorities
1. **[CRITICAL] Production `PrismaClient` & `pg.Pool` Leak (`src/lib/db/prisma.ts`)** — In `NODE_ENV === "production"`, `getPrismaClient()` skips caching on `globalThis`, creating a **new `pg.Pool` and `PrismaClient` on every call**. Under even light traffic, this exhausts PostgreSQL `max_connections` and leaks sockets/memory.
2. **[HIGH] Uncached `BusinessSettings` & Public Menu Reads (`src/features/business-settings/service.ts`, `src/features/menu/service.ts`, `src/app/api/menu/route.ts`, `src/app/api/business-settings/route.ts`)** — Every public page render (via `PublicFooter`) and API fetch hits PostgreSQL directly without caching, even though `cacheComponents: true` is enabled in `next.config.ts`.
3. **[HIGH] Argon2id Hashing Before Reset Token Verification (`src/features/auth/password-reset.ts`)** — `completeAdminPasswordReset()` hashes the submitted password (19 MiB RAM + CPU) *before* checking whether the reset token is valid, unused, and unexpired.
4. **[HIGH] Unbounded In-Memory Rate Limit Map (`src/features/auth/password-reset.ts`)** — `requestLog = new Map<string, number[]>()` never evicts stale keys and does not share state across restarts or multiple instances.
5. **[HIGH] Report Query Index Mismatches & Duplicate Scans (`prisma/schema.prisma`, `src/features/reports/service.ts`)** — Reports filter on `payments.paidAt` and `table_sessions.closedAt`, but indexes exist only on `(status, createdAt)` and `(status, openedAt)`. Additionally, `getAdminReport()` scans the same filtered slices twice.

---

## 2. Current Architecture & Resource Usage

### Stack Overview
- **Framework:** Next.js `16.4.6` (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`)
- **Runtime:** React `19.3.0`, Node.js, PostgreSQL via `pg` `^8.23.1` + `@prisma/adapter-pg` + Prisma `^7.10.1`
- **Auth & Security:** DB-backed `StaffSession` with SHA-256 token hashes, `argon2` (`argon2id`, 19 MiB memoryCost, timeCost 2, parallelism 1), HttpOnly cookies, CSRF/origin protections
- **Validation & API:** `zod` `^4.6.7`, OpenAPI spec + `swagger-ui-dist` `^5.36.0`
- **Email:** `@getbrevo/brevo` `^6.5.0`
- **QR & Uploads:** `qrcode` `^1.5.4`, local filesystem uploads (`public/uploads/products/`)

### Measured vs. Runtime-Only Metrics

| Metric | Current Audit Finding | Measurement Status |
|---|---|---|
| Static files in `public/` | 25 files; largest is `little-canada-exterior.webp` (199.9 KB); duplicate assets found (see Section 7) | **Measured** (disk) |
| Raw `<img>` tags in `src/` | 9 occurrences across 6 components | **Measured** (static) |
| Active polling loops | 2 (`KitchenDashboard`: 10 s, `CustomerOrderTracker`: 12 s) | **Measured** (static) |
| Queries per `getAdminReport()` call | 7 parallel queries | **Measured** (static) |
| Queries per `listAdminStaff()` call | 6 parallel queries (4 separate `count` calls for stats) | **Measured** (static) |
| Queries per `StaffDashboardOverview` load | 2 API calls fetching up to 100 sessions + 100 tables | **Measured** (static) |
| `pg.Pool` max connections in prod | Unlimited new pools per call (bug) | **Measured** (static) |
| Actual query latency (p50/p95) | Unknown | *Requires runtime profiling (`EXPLAIN ANALYZE`)* |
| Production JS bundle sizes | Unknown | *Requires `npm run build` bundle analysis* |
| Peak RSS memory & CPU under load | Unknown | *Requires runtime/load testing* |
| Active DB connections under traffic | Unknown | *Requires `pg_stat_activity` in production* |

---

## 3. Database Optimization Opportunities

### DB-1: Production `PrismaClient` & `pg.Pool` Not Cached (CRITICAL)
- **Priority:** Critical
- **Affected file:** `src/lib/db/prisma.ts` (lines 33–36)
- **Current behavior:** `globalForPrisma.prismaPool` and `globalForPrisma.prismaClient` are assigned **only** when `process.env.NODE_ENV !== "production"`.
- **Identified inefficiency:** In production Node.js deployments, every call to `getPrismaClient()` instantiates a brand-new `pg.Pool` (default `max: 10` connections per pool) and a new `PrismaClient`. Connections are never reused or closed.
- **Recommended improvement:** Cache `pool` and `client` on `globalForPrisma` in Node.js production as well (not only non-production), and explicitly configure conservative pool settings suitable for free-tier Postgres (e.g., `max: 5`, `idleTimeoutMillis: 30_000`, `connectionTimeoutMillis: 5_000`). Keep the separate comment/path if deploying to Cloudflare Workers with Hyperdrive.
- **Expected resource benefit:** Drops active DB connections from unbounded/growing to a hard cap (e.g., max 5 per Node.js process); eliminates massive memory/socket leaks and connection exhaustion errors.
- **Possible risks:** Ensure tests or scripts that instantiate custom `PrismaClient` instances still close their own pools; verify serverless/edge adapters separately.
- **Safe without schema change?** **Yes.**

### DB-2: Missing Indexes for Report & Polling Queries (HIGH)
- **Priority:** High
- **Affected files:** `prisma/schema.prisma`, `src/features/reports/service.ts`, `src/features/orders/kitchen-service.ts`
- **Current behavior:**
  - `Payment` has `@@index([status, createdAt])`, but `getAdminReport()` filters by `WHERE status = 'PAID' AND paidAt IS NOT NULL AND paidAt >= ? AND paidAt < ?`.
  - `TableSession` has `@@index([status, openedAt])`, but `getAdminReport()` filters by `openedAt` (without `status`) and `WHERE status = 'CLOSED' AND closedAt >= ? AND closedAt < ?`.
  - `Order` has `@@index([status, createdAt])`, but `KitchenDashboard` incremental polling filters by `WHERE status IN (...) AND updatedAt > ?`.
- **Identified inefficiency:** As order/payment history grows, PostgreSQL will fall back to broader index scans or sequential scans.
- **Recommended improvement:** Add composite indexes aligned with real `WHERE` clauses:
  - `Payment`: `@@index([status, paidAt])`
  - `TableSession`: `@@index([openedAt])` and `@@index([status, closedAt])`
  - `Order`: `@@index([status, updatedAt])`
- **Expected resource benefit:** Faster report generation and low-CPU incremental kitchen polling as tables grow.
- **Possible risks:** Slight write overhead on inserts/updates (negligible for restaurant order volume) and small index storage increase.
- **Safe without schema change?** **No** (requires a Prisma migration).

### DB-3: Duplicate B-Tree Indexes on `@unique` Columns (LOW)
- **Priority:** Low
- **Affected file:** `prisma/schema.prisma` (`StaffSession.tokenHash`, `Order.trackingTokenHash`)
- **Current behavior:** Both columns are marked `@unique` (which automatically creates a unique B-tree index in PostgreSQL) **and** also declare explicit `@@index([tokenHash])` / `@@index([trackingTokenHash])`.
- **Identified inefficiency:** Redundant duplicate indexes consume extra disk space and double index-maintenance writes on every session creation and order insert.
- **Recommended improvement:** Remove the redundant `@@index([tokenHash])` and `@@index([trackingTokenHash])` declarations while keeping `@unique`.
- **Expected resource benefit:** Minor storage savings and fewer index write operations.
- **Possible risks:** None when `@unique` remains intact.
- **Safe without schema change?** **No** (requires a Prisma migration).

### DB-4: `getAdminReport()` Scans Same Filtered Table Slices Twice (MEDIUM)
- **Priority:** Medium
- **Affected file:** `src/features/reports/service.ts` (lines 130–208)
- **Current behavior:** Executes 7 parallel queries:
  1. `dailyRevenueRows` and `methodRows` both scan `payments WHERE status = 'PAID' AND paidAt >= ? AND paidAt < ?`.
  2. `dailyClosedRows` and `closedAggregateRows` both scan `table_sessions WHERE status = 'CLOSED' AND closedAt >= ? AND closedAt < ?`.
- **Identified inefficiency:** Doubles database I/O and CPU for payments and closed sessions on every dashboard/report load, and occupies more pool connections concurrently via `Promise.all`.
- **Recommended improvement:**
  - Combine `dailyRevenueRows` and `methodRows` into a single `GROUP BY day, method` query and sum by day and by method in Node.js using `Prisma.Decimal`.
  - Combine `dailyClosedRows` and `closedAggregateRows` into a single `GROUP BY day` query returning both `COUNT(*)` and `AVG(...)` (or `SUM(duration)` + `COUNT(*)` so the overall average is exact).
- **Expected resource benefit:** Reduces report DB queries from **7 → 5** (29% fewer queries and less concurrent pool pressure).
- **Possible risks:** Preserve exact `Prisma.Decimal` rounding and weighted average calculation (use `SUM(duration_seconds) / SUM(count)`, not average of daily averages).
- **Safe without schema change?** **Yes.**

### DB-5: `listAdminStaff()` Fires 4 Separate `count()` Queries for Stats (MEDIUM)
- **Priority:** Medium
- **Affected file:** `src/features/staff-management/service.ts` (lines 108–126)
- **Current behavior:** Runs `findMany` + `count(filtered)` + 4 separate `count()` queries (`total`, `active`, `staffCount`, `kitchenCount`).
- **Identified inefficiency:** 4 table/index count passes instead of 1 grouped query.
- **Recommended improvement:** Replace the 4 stats `count()` queries with a single `prismaClient.user.groupBy({ by: ["role", "isActive"], where: { role: { in: MANAGEABLE_ROLES } }, _count: { _all: true } })` and compute all 5 totals in memory.
- **Expected resource benefit:** Reduces `listAdminStaff()` DB queries from **6 → 3**.
- **Possible risks:** None; output DTO shape stays identical.
- **Safe without schema change?** **Yes.**

### DB-6: Unnecessary Re-reads Inside Transactions (LOW)
- **Priority:** Low
- **Affected files:**
  - `src/features/payments/service.ts` (lines 459–475): After locking `table_sessions` via `SELECT ... FOR UPDATE`, re-fetches `tx.tableSession.findUnique(...)` to build the DTO.
  - `src/features/table-sessions/service.ts` (line 352): After closing the session inside a transaction, calls `getTableSessionById()` which re-queries the session, orders, payment, and user relations from scratch.
- **Identified inefficiency:** Extra round-trips inside/right after write transactions.
- **Recommended improvement:** In `recordSessionPayment()`, fetch the needed `tableSession` metadata or `tableNumber` in the locking query or join once. In `closeTableSession()`, select the required fields during the existing transaction lookup when building the response.
- **Expected resource benefit:** 1 fewer DB query per payment record and 1 fewer DB query per session close.
- **Possible risks:** Low; preserve locking order (`table_sessions` row locked first).
- **Safe without schema change?** **Yes.**

### DB-7: No Expired-Record Cleanup for Auth/Idempotency Tables (MEDIUM)
- **Priority:** Medium
- **Affected schema models:** `IdempotencyRecord`, `StaffSession`, `PasswordResetToken`
- **Current behavior:** All three tables index `expiresAt`, and `src/` only deletes a single expired `IdempotencyRecord` if the exact same key is retried. There is no periodic cleanup job anywhere in `src/` (only test cleanup in `scripts/verify-db-integrity.ts`).
- **Identified inefficiency:** Expired rows accumulate indefinitely, inflating PostgreSQL storage, backup sizes, and index depth on free-tier storage limits (often 500 MB–1 GB).
- **Recommended improvement:** Add a lightweight, bounded cleanup script (e.g., `scripts/cleanup-expired.ts`) or piggyback occasional low-probability cleanup / manual cron calling `deleteMany({ where: { expiresAt: { lt: new Date() } } })` (and revoked `staff_sessions` older than retention window). No Redis or paid job runner required.
- **Expected resource benefit:** Prevents unbounded database storage growth over months of operation.
- **Possible risks:** Keep `IdempotencyRecord` retention >= 24h TTL and never delete non-expired tokens or audit logs.
- **Safe without schema change?** **Yes.**

---

## 4. API & Server Optimization Opportunities

### API-1: Uncached `BusinessSettings` & Public Menu Data (HIGH)
- **Priority:** High
- **Affected files:**
  - `src/features/business-settings/service.ts` (`getPublicBusinessSettings`)
  - `src/features/menu/service.ts` (`getPublicMenu`)
  - `src/app/api/menu/route.ts`
  - `src/app/api/business-settings/route.ts`
  - `src/features/public-site/components/public-footer.tsx`
- **Current behavior:**
  - `PublicFooter` calls `getPublicBusinessSettings()` uncached on every public page request.
  - `GET /api/business-settings` explicitly sets `Cache-Control: no-store`.
  - `GET /api/menu` sets **no** `Cache-Control` header and runs a full category+product query on every call.
- **Identified inefficiency:** Read-heavy, rarely changing public data triggers fresh DB queries on every visitor load.
- **Recommended improvement:**
  - Cache `getPublicBusinessSettings()` and `getPublicMenu()` with Next.js cache components (`"use cache"` + `cacheTag` / `cacheLife`) and invalidate via `revalidateTag()` in `updateBusinessSettings`, category mutations, and product mutations.
  - Add conservative HTTP cache headers on `GET /api/menu` (e.g., `public, s-maxage=60, stale-while-revalidate=300`) and `GET /api/business-settings` (e.g., `public, s-maxage=120, stale-while-revalidate=600`).
  - Note: Keep customer order submission validation strictly uncached and authoritative against PostgreSQL.
- **Expected resource benefit:** Eliminates the vast majority of public-site DB reads (estimated 80–95% reduction for public traffic, *requires runtime measurement*).
- **Possible risks:** Brief staleness window (up to cache TTL) if invalidation is missed on a mutation path; ensure all admin menu/settings write routes call invalidation.
- **Safe without schema change?** **Yes.**

### API-2: Deduplicate `getCurrentUser()` Within a Single SSR Render (MEDIUM)
- **Priority:** Medium
- **Affected file:** `src/features/auth/auth.ts`
- **Current behavior:** `getCurrentUser()` directly calls `validateStaffSession()` on every invocation without React `cache()`.
- **Identified inefficiency:** When a protected layout and its nested page (or multiple server components) both call `requirePageRole()` / `getCurrentUser()` during the same SSR request, PostgreSQL is queried multiple times for the exact same session token.
- **Recommended improvement:** Wrap cookie-based session lookup in React's `cache()` (keeping the `rawTokenOverride` / custom `prismaClient` path uncached for Route Handlers and tests).
- **Expected resource benefit:** Cuts duplicate session validation queries to 1 per SSR page render.
- **Possible risks:** None when scoped to per-request React `cache()`. Do not cache sessions across requests.
- **Safe without schema change?** **Yes.**

### API-3: `completeAdminPasswordReset()` Hashes Password Before Token Validation (HIGH — CPU/RAM DoS)
- **Priority:** High
- **Affected file:** `src/features/auth/password-reset.ts` (lines 147–172)
- **Current behavior:** Calls `await hashPassword(newPassword)` (Argon2id, 19 MiB RAM) **before** querying `passwordResetToken` to verify the token exists, is unused, and is not expired.
- **Identified inefficiency:** Any unauthenticated caller submitting random invalid tokens forces expensive 19 MiB Argon2id hashing on every request, creating CPU/memory exhaustion risk on low-resource hosting.
- **Recommended improvement:** Validate token existence, `usedAt === null`, `expiresAt > now`, `role === "ADMIN"`, and `isActive` **first**, and only call `hashPassword(newPassword)` after the token passes validation (then keep the atomic `updateMany` single-use claim).
- **Expected resource benefit:** Rejects invalid reset requests in ~1 ms with negligible CPU/RAM instead of allocating 19 MiB per request.
- **Possible risks:** Keep generic error messages to avoid leaking whether a token was expired vs. used vs. unknown.
- **Safe without schema change?** **Yes.**

### API-4: Unbounded In-Memory Rate Limit Map (HIGH — Memory Leak)
- **Priority:** High
- **Affected file:** `src/features/auth/password-reset.ts` (lines 17, 27–41)
- **Current behavior:** `const requestLog = new Map<string, number[]>()` only filters timestamps when the exact same key (`ip:...` or `email:...`) is hit again. Old keys are never purged.
- **Identified inefficiency:** Slow, unbounded memory growth under varied client IPs or email probes.
- **Recommended improvement:** Add periodic pruning inside `checkRateLimit()` (e.g., evict expired entries when `requestLog.size > 500` or every N calls) and enforce a hard max map size cap (LRU/oldest-entry eviction).
- **Expected resource benefit:** Bounds rate-limit memory usage permanently to a few KB without requiring Redis.
- **Possible risks:** Still single-instance only; note that multi-instance production deployments would need platform-level rate limiting.
- **Safe without schema change?** **Yes.**

### API-5: Missing `Cache-Control: no-store` on Order Tracking Endpoint (LOW)
- **Priority:** Low
- **Affected file:** `src/app/api/orders/track/[token]/route.ts`
- **Current behavior:** Returns `jsonSuccess({ order }, 200)` without calling `applyNoCacheHeaders(...)` (unlike `/api/kitchen/orders` and `/api/admin/reports`).
- **Identified inefficiency / correctness risk:** Intermediary proxies or browsers may serve stale order statuses during customer polling, or cache private tracking responses.
- **Recommended improvement:** Wrap response with `applyNoCacheHeaders(jsonSuccess({ order }, 200))` and `applyNoCacheHeaders(handleApiError(error))`.
- **Expected resource benefit:** Guarantees fresh status updates and prevents proxy caching of customer tracking data.
- **Possible risks:** None.
- **Safe without schema change?** **Yes.**

### API-6: `swagger-ui-dist` in Production Dependencies (LOW)
- **Priority:** Low
- **Affected files:** `package.json`, `src/app/api-docs/page.tsx`
- **Current behavior:** `swagger-ui-dist` (`^5.36.0`) is listed in production `dependencies`.
- **Identified inefficiency:** Increases node_modules / deployment artifact size for a developer documentation page.
- **Recommended improvement:** Verify whether `/api-docs` is required in production; if not, gate it behind `NODE_ENV !== "production"` or move docs tooling out of runtime bundle.
- **Expected resource benefit:** Smaller deployment image/install footprint (*actual byte size requires build measurement*).
- **Possible risks:** Do not remove if external clients rely on `/api-docs` in production.
- **Safe without schema change?** **Yes.**

---

## 5. Frontend Optimization Opportunities

### FE-1: `StaffDashboardOverview` Over-Fetches Up to 100 Tables & 100 Sessions (MEDIUM)
- **Priority:** Medium
- **Affected file:** `src/features/staff/components/staff-dashboard-overview.tsx` (lines 46–66)
- **Current behavior:** Fetches `fetchAdminTableSessions({ status: "OPEN", page: 1, pageSize: 100 })` and `fetchAdminTables({ isActive: "true", page: 1, pageSize: 100 })` on mount.
- **Identified inefficiency:** `tablesRes.data.items` is discarded completely—only `pagination.total` is read! All 100 table rows (including generated `qrUrl` strings and session counts) are queried, serialized, and downloaded for a single integer.
- **Recommended improvement:** Request `pageSize: 1` for `fetchAdminTables({ isActive: "true", page: 1, pageSize: 1 })` since only `pagination.total` is needed. For `openSessions`, request only the rows actually displayed or a smaller practical page size (if payment-needed count must stay exact across >100 open sessions, keep server-side count).
- **Expected resource benefit:** Significantly smaller JSON payload and lower DB serialization work on every Staff Overview load.
- **Possible risks:** Keep `openSessions` logic accurate when computing `paymentNeededCount`.
- **Safe without schema change?** **Yes.**

### FE-2: Raw `<img>` Tags Bypass Responsive Sizing & Optimization (MEDIUM)
- **Priority:** Medium
- **Affected files (9 occurrences):**
  - `src/features/menu/components/product-manager.tsx` (lines 438, 542, 837)
  - `src/features/orders/components/customer-order-experience.tsx` (line 584)
  - `src/features/orders/components/product-detail-sheet.tsx` (line 86)
  - `src/features/public-site/components/featured-menu-carousel.tsx` (line 238)
  - `src/features/public-site/components/hero-video-section.tsx` (line 209)
  - `src/features/public-site/components/public-menu-browser.tsx` (line 186)
  - `src/features/tables/components/table-qr-dialog.tsx` (line 96 — data URL, appropriate as `<img>`)
- **Current behavior:** Product thumbnails and carousel images use raw `<img>` tags without `loading="lazy"`, `decoding="async"`, or responsive `sizes` / Next.js `<Image>`.
- **Identified inefficiency:** All menu product images load eagerly at full uploaded resolution (up to 5 MB each), increasing mobile bandwidth and LCP/memory usage.
- **Recommended improvement:** Add `loading="lazy"` and `decoding="async"` on below-the-fold product images, or migrate suitable local/static images to `next/image` with explicit `sizes` (leave QR data URLs as `<img>`).
- **Expected resource benefit:** Lower initial page bandwidth and faster mobile rendering.
- **Possible risks:** Note that Next.js Image Optimization runs CPU work on the Node.js server when optimizing dynamically; on ultra-low-CPU hosting, pre-compressing uploads to WebP/JPEG at upload time (see Section 7) + `unoptimized` or CDN delivery may be safer than on-the-fly resizing.
- **Safe without schema change?** **Yes.**

### FE-3: Good Existing Baseline — All Pages/Layouts Are Server Components
- All files under `src/app/**/page.tsx` and `src/app/**/layout.tsx` are Server Components. No bloated root-level `"use client"` wrapper was found.
- Client-side bundle sizes should still be verified after `npm run build` (not measured in this read-only audit).

---

## 6. Polling & Refresh Optimization

| Component | Purpose | Interval | Max Requests / Min (per open tab) | Visibility-Aware? | Uses Incremental Cursor? | Recommendation |
|---|---|---|---|---|---|---|
| `src/features/orders/components/kitchen-dashboard.tsx` | Live incoming & active kitchen orders | **10 s** (`KITCHEN_POLL_INTERVAL_MS`) | **6 req/min** | Yes (`document.visibilityState`) | Yes (`updatedAfter`) on `ACTIVE` page 1 | Keep near real-time; **skip `order.count()`** on incremental polls; switch `visibilitychange` focus handler to call `pollIncremental()` instead of unconditional `loadFullQueue(false)`; add DB index on `(status, updatedAt)`. |
| `src/features/orders/components/customer-order-tracker.tsx` | Customer order status tracking | **12 s** (`TRACKING_POLL_INTERVAL_MS`) | **5 req/min** | Yes (`document.visibilityState`) | No (single-order fetch) | Keep near real-time for active orders; stop polling on terminal statuses (`SERVED`/`CANCELLED`, already implemented); consider optional backoff (e.g., 12 s → 20 s after 5+ minutes) and add `Cache-Control: no-store`. |
| `AdminDashboardOverview` | Admin overview stats | None (manual Refresh button) | 0 background | N/A | N/A | Already optimal; no polling. |
| `StaffDashboardOverview` | Staff open sessions & tables | None (manual/mount load) | 0 background | N/A | N/A | Already optimal; no polling. |
| `FeaturedMenuCarousel` | UI carousel auto-advance | Local UI interval only | 0 network | N/A | N/A | Pure client animation; no backend load. |

### Specific Polling Improvement: Skip `COUNT(*)` on Kitchen Incremental Polls (MEDIUM)
- **Affected file:** `src/features/orders/kitchen-service.ts` (`listKitchenOrders`)
- **Current behavior:** Every 10-second poll from `KitchenDashboard` runs both `prismaClient.order.count({ where })` and `prismaClient.order.findMany({ where })`, even when `updatedAfter` is set and the UI ignores `pagination.total`.
- **Recommended improvement:** When `query.updatedAfter` is provided (incremental sync), skip `order.count()` and return `total: rows.length`.
- **Expected resource benefit:** Cuts kitchen polling DB queries in half (**2 → 1 query per 10 s poll per tab**).
- **Possible risks:** Ensure any API caller relying on `pagination.total` only passes `updatedAfter` for incremental delta sync (current OpenAPI contract documents `updatedAfter` for polling).
- **Safe without schema change?** **Yes.**

---

## 7. Storage & Bandwidth Optimization

### ST-1: Local Disk Product Image Uploads with No Compression or Orphan Cleanup (HIGH for ephemeral hosts)
- **Priority:** High
- **Affected file:** `src/features/menu/upload.ts` (`saveProductImageFile`)
- **Current behavior:**
  - Writes uploaded files directly to `public/uploads/products/${uuid}.${ext}` (max **5 MB** per image).
  - Performs MIME & magic-byte validation (good security), **but no resizing, compression, or format normalization**.
  - When a product's image is replaced or the product is deleted, the old image file is never deleted from disk.
- **Identified inefficiency:**
  - Ephemeral free-tier filesystems wipe `public/uploads/` on redeploy/restart.
  - A single 5 MB mobile photo wastes storage and downloads slowly on mobile networks for every menu viewer.
  - Duplicate files already exist in `public/uploads/products/`:
    - `df5d4b2e-26a4-4dad-9f9f-be848d096772.webp` (43.5 KB) and `0ad45ccc-771e-4925-821b-16fdea242b1a.webp` (43.5 KB)
    - `4d96f123-c9c8-48bb-81ac-2001112cd18a.webp` (39.8 KB) and `eb690fb0-e2ee-4fda-9221-3dd40506d2e9.webp` (39.8 KB)
- **Recommended improvement:**
  - When migrating to Cloudflare R2 (already prepared in `src/lib/config/env.ts` — R2 free tier has 10 GB storage & zero egress), store compressed WebP images sized appropriately (e.g., max 1200 px wide, target <150 KB).
  - Add safe orphan-image deletion when a product image is replaced or a product is deleted.
  - For now, keep local uploads strictly for dev and document the ephemeral disk limitation for production.
- **Expected resource benefit:** Eliminates data loss on redeploy; cuts menu image bandwidth by ~80–95% for large phone uploads (*requires real sample upload testing*).
- **Possible risks:** Don't delete an image file if another product references the same URL.
- **Safe without schema change?** **Yes.**

### ST-2: Duplicate & Unused Static Assets in `public/` (LOW)
- **Priority:** Low
- **Affected files:**
  - Identical size pair: `public/images/gallery/cafe-interior-counter.webp` (29.1 KB) and `public/images/about/little-canada-counter.webp` (29.1 KB)
  - Unused starter SVGs: `public/next.svg` (1.3 KB), `public/globe.svg` (1.0 KB), `public/file.svg` (0.4 KB), `public/window.svg` (0.4 KB), `public/vercel.svg` (0.1 KB)
  - Largest image: `public/images/brand/little-canada-exterior.webp` (199.9 KB)
- **Identified inefficiency:** Minor redundant static storage and repo weight.
- **Recommended improvement:** Reuse one canonical image path instead of duplicating identical files; remove unused Next.js template SVGs after confirming no references; optionally re-encode `little-canada-exterior.webp` at lower quality if visually acceptable.
- **Expected resource benefit:** Minor storage and initial hero/exterior bandwidth savings (~30–100 KB).
- **Possible risks:** Update any references before removing duplicate asset paths.
- **Safe without schema change?** **Yes.**

---

## 8. Security & Correctness Considerations

All recommended optimizations preserve existing security and correctness guarantees:
- **RBAC & Auth:** React `cache()` on `getCurrentUser()` is strictly per-request; no cross-request session caching is recommended.
- **CSRF/Origin Protection:** Unchanged.
- **Order & Payment Integrity:** `submitCustomerOrder`, `recordSessionPayment`, and `closeTableSession` retain `SELECT ... FOR UPDATE` row locking on `table_sessions`, `Prisma.Decimal` arithmetic, idempotency keys, and audit logs.
- **Two Security/Efficiency Issues Found:**
  1. `completeAdminPasswordReset()` performs Argon2id hashing *before* validating the reset token (API-3) — fixing this actually **improves** DoS resistance.
  2. `requestLog` rate-limit `Map` in `password-reset.ts` never evicts stale keys (API-4) — fixing this prevents memory exhaustion.
  3. `/api/orders/track/[token]` lacks `Cache-Control: no-store` (API-5) — adding it prevents proxy caching of private customer order tracking data.
- **Argon2id Memory Note:** `memoryCost: 19_456` (19 MiB) is OWASP-compliant and should **not** be lowered; instead, ensure login/reset endpoints stay rate-limited so concurrent password hashes cannot OOM a 256–512 MiB container.

---

## 9. Recommended Implementation Priorities

| Phase | Priority | Item | Schema Change? | Effort |
|---|---|---|---|---|
| **Phase 1 (Immediate)** | Critical | Fix production `PrismaClient` / `pg.Pool` caching + conservative pool limits (`DB-1`) | No | Low |
| **Phase 1 (Immediate)** | High | Validate reset token before Argon2id hashing (`API-3`) | No | Low |
| **Phase 1 (Immediate)** | High | Bound/prune `password-reset.ts` rate-limit `Map` (`API-4`) | No | Low |
| **Phase 1 (Immediate)** | Low | Add `applyNoCacheHeaders()` to `/api/orders/track/[token]` (`API-5`) | No | Trivial |
| **Phase 2 (High Value)** | High | Cache `getPublicBusinessSettings()` & `getPublicMenu()` with tag invalidation + `Cache-Control` headers (`API-1`) | No | Medium |
| **Phase 2 (High Value)** | Medium | Wrap `getCurrentUser()` cookie lookup in React `cache()` (`API-2`) | No | Low |
| **Phase 2 (High Value)** | Medium | Combine duplicate scans in `getAdminReport()` (7 → 5 queries) (`DB-4`) | No | Low |
| **Phase 2 (High Value)** | Medium | Replace 4 stats `count()` calls in `listAdminStaff()` with 1 `groupBy` (6 → 3 queries) (`DB-5`) | No | Low |
| **Phase 2 (High Value)** | Medium | Skip `order.count()` on kitchen incremental `updatedAfter` polls (`Section 6`) | No | Low |
| **Phase 2 (High Value)** | Medium | Change `StaffDashboardOverview` tables fetch from `pageSize: 100` to `pageSize: 1` (`FE-1`) | No | Trivial |
| **Phase 3 (Schema & Cleanup)** | High | Add missing composite indexes on `Payment(status, paidAt)`, `TableSession(openedAt)`, `TableSession(status, closedAt)`, `Order(status, updatedAt)` (`DB-2`) | Yes | Low |
| **Phase 3 (Schema & Cleanup)** | Low | Remove redundant duplicate indexes on `@unique` columns (`DB-3`) | Yes | Trivial |
| **Phase 3 (Schema & Cleanup)** | Medium | Add periodic cleanup script for expired `IdempotencyRecord`, `StaffSession`, `PasswordResetToken` rows (`DB-7`) | No | Low |
| **Phase 4 (Media & Polish)** | High | Migrate product uploads to R2 + compress images + orphan file cleanup (`ST-1`) | No | Medium |
| **Phase 4 (Media & Polish)** | Medium | Add `loading="lazy"` / `decoding="async"` or responsive image handling (`FE-2`) | No | Low |
| **Phase 4 (Media & Polish)** | Low | Deduplicate static assets & remove unused template SVGs (`ST-2`) | No | Trivial |

---

## 10. Potential Risks & Dependencies

1. **Pool sizing on free-tier PostgreSQL:** When fixing `DB-1`, match `pg.Pool({ max })` to your actual database plan (e.g., Supabase/Neon free tiers often cap direct connections tightly; prefer pooled connection URLs where available).
2. **Cache invalidation completeness (`API-1`):** Every mutation affecting menu categories, products, or business settings must invalidate the corresponding cache tag so updates appear immediately.
3. **Production measurement baseline:** Before and after Phase 1–2, run `npm run build` to record real JS bundle sizes and profile slow endpoints with PostgreSQL `EXPLAIN ANALYZE` and `pg_stat_activity`.
4. **Migration coordination (`DB-2`, `DB-3`):** Only apply index changes in a dedicated migration window once approved.
5. **Ephemeral disk uploads (`ST-1`):** If deploying to a host without persistent disks, prioritize Cloudflare R2 integration (env vars are already wired in `src/lib/config/env.ts`).
