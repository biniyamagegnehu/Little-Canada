# Phase 20 — Application-Level Performance Optimization

**Date:** 2026-12-29  
**Reference:** `docs/performance-optimization-audit.md`  
**Previous Phase:** `docs/phase-19-critical-resource-optimization.md`  
**Scope:** Phase 2 items only (`API-1`, `API-2`, `DB-4`, `DB-5`, kitchen incremental polling `COUNT(*)` removal, `FE-1`)  
**Constraints respected:** No Prisma schema changes, no migrations, no Redis/paid infrastructure, no ETB/Brevo changes, no UI redesign, no auth/RBAC/CSRF weakening, no order/payment transaction changes, no Git operations, no Phase 3/4 items.

---

## 1. Optimizations Implemented

### 1.1 `API-1` — Cache Public Business Settings & Menu Data
- **Original issue:** Every public page load (via `PublicFooter`) and every `GET /api/menu` / `GET /api/business-settings` request hit PostgreSQL directly with no Next.js cache or HTTP CDN cache headers. `GET /api/business-settings` explicitly sent `Cache-Control: no-store`.
- **New implementation:**
  - Added centralized cache tags and safe invalidation helpers in `src/lib/cache/public-cache.ts`:
    - `CACHE_TAGS.PUBLIC_BUSINESS_SETTINGS = "public-business-settings"`
    - `CACHE_TAGS.PUBLIC_MENU = "public-menu"`
    - `invalidatePublicBusinessSettingsCache()` — calls `revalidateTag(tag, { expire: 0 })` and `revalidatePath()` on `/`, `/menu`, `/about`, `/gallery`, `/contact`.
    - `invalidatePublicMenuCache()` — calls `revalidateTag(tag, { expire: 0 })` and `revalidatePath()` on `/`, `/menu`.
  - Wrapped default public reads with Next.js 16 Cache Components (`"use cache"`, `cacheTag`, `cacheLife`):
    - `getCachedPublicBusinessSettings()` in `src/features/business-settings/service.ts` (`cacheLife("hours")`).
    - `getCachedPublicMenu()` in `src/features/menu/service.ts` (`cacheLife("minutes")`).
  - Preserved custom `prismaClient` overrides (for tests) and added a targeted `isNextCacheUnavailableError()` fallback so Route Handlers invoked directly inside `node:test` (outside the Next.js runtime) still hit the database instead of failing on `cacheTag()`.
  - Added HTTP `Cache-Control` headers:
    - `GET /api/menu`: `public, s-maxage=60, stale-while-revalidate=300`
    - `GET /api/business-settings`: `public, s-maxage=120, stale-while-revalidate=600`
  - **Cache invalidation wired on every successful mutation only:**
    - `PATCH /api/admin/business-settings` → `invalidatePublicBusinessSettingsCache()`
    - `POST /api/admin/categories` → `invalidatePublicMenuCache()`
    - `PATCH /api/admin/categories/[id]` → `invalidatePublicMenuCache()`
    - `DELETE /api/admin/categories/[id]` → `invalidatePublicMenuCache()`
    - `POST /api/admin/products` → `invalidatePublicMenuCache()`
    - `PATCH /api/admin/products/[id]` → `invalidatePublicMenuCache()`
    - `DELETE /api/admin/products/[id]` → `invalidatePublicMenuCache()`
  - Customer order submission, payments, and order tracking remain strictly uncached.

### 1.2 `API-2` — Per-Request Caching for `getCurrentUser()`
- **Original issue:** Layouts (`requirePageRole()` → `resolveProtectedRouteAccess()` → `getCurrentUser()`) and nested pages (`/admin`, `/admin/tables`, `/kitchen`, `/staff`) each called `getCurrentUser()` independently during the same SSR render, validating the same session token twice in PostgreSQL.
- **New implementation:**
  - Wrapped the default cookie-based lookup in React `cache()` (`getCurrentUserFromCookiesCached`) inside `src/features/auth/auth.ts`.
  - Strictly scoped to a single server render request — never cached globally or across requests.
  - Bypasses React `cache()` whenever a custom `prismaClient` or `rawTokenOverride` is passed (Route Handlers, tests).
  - Preserves expiration, revocation, role, and `isActive` checks.

### 1.3 `DB-4` — Consolidate Admin Report Queries
- **Original issue:** `getAdminReport()` ran **7 parallel queries**, scanning the same filtered `payments` slice twice (`dailyRevenueRows` + `methodRows`) and the same filtered `table_sessions` closed slice twice (`dailyClosedRows` + `closedAggregateRows`).
- **New implementation (`src/features/reports/service.ts`):**
  - Combined payment queries into a single `GROUP BY day, method` query and accumulated daily revenue and method breakdowns using `Prisma.Decimal` in memory.
  - Combined closed-session queries into a single `GROUP BY day` query returning `COUNT(*)` and `SUM(EXTRACT(EPOCH FROM ("closedAt" - "openedAt")) / 60.0)`, computing the exact weighted overall average duration in memory (`totalClosedDurationMinutes / closedCount`).
  - Reduced queries per report load from **7 → 5** (29% fewer queries).
  - Preserved exact timezone boundaries, `PAID`-only filtering, `Prisma.Decimal` precision, and response DTO structure.

### 1.4 `DB-5` — Consolidate Admin Staff Queries
- **Original issue:** `listAdminStaff()` ran **6 parallel queries**: `findMany`, filtered `count`, plus 4 separate `count()` queries for dashboard stats (`total`, `active`, `staffCount`, `kitchenCount`).
- **New implementation (`src/features/staff-management/service.ts`):**
  - Replaced the 4 stats `count()` queries with a single `prismaClient.user.groupBy({ by: ["role", "isActive"], where: { role: { in: MANAGEABLE_ROLES } }, _count: { _all: true } })`.
  - Reduced queries per staff-list load from **6 → 3** (50% fewer queries).
  - Preserved search, role/status filters, pagination, sorting, DTO structure, and exclusion of `passwordHash`.

### 1.5 Kitchen Dashboard Polling Optimization
- **Original issue:** Every 10-second incremental poll (`updatedAfter`) in `listKitchenOrders()` executed both `prismaClient.order.count({ where })` and `prismaClient.order.findMany({ where })` even though incremental delta sync ignores `pagination.total`. In addition, returning to a hidden tab triggered an unconditional `loadFullQueue(false)`.
- **New implementation:**
  - In `src/features/orders/kitchen-service.ts`, when `query.updatedAfter` is provided, skips `order.count()` and returns `total: rows.length`, `totalPages: 1`. Full-load queries (without `updatedAfter`) remain unchanged.
  - In `src/features/orders/components/kitchen-dashboard.tsx`, `visibilitychange` back to visible calls `pollIncremental()` (which automatically falls back to `loadFullQueue(false)` if not on `ACTIVE` page 1 or if no cursor exists yet).
  - Reduced DB queries per incremental 10-second poll from **2 → 1** (50% fewer queries).

### 1.6 `FE-1` — Reduce Staff Dashboard Over-Fetching
- **Original issue:** `StaffDashboardOverview` called `fetchAdminTables({ isActive: "true", page: 1, pageSize: 100 })` on mount, discarding all 100 returned table records (including generated QR URLs) and reading only `pagination.total`.
- **New implementation (`src/features/staff/components/staff-dashboard-overview.tsx`):**
  - Changed the active-tables fetch to `pageSize: 1` so only 1 row + exact `pagination.total` is transferred.
  - Left `openSessions` fetch unchanged (`pageSize: 100`) so `paymentNeededCount` and the open-session list remain accurate without adding a new backend endpoint.

---

## 2. Files Modified / Added

### Added
- `src/lib/cache/public-cache.ts`
- `docs/phase-20-application-performance-optimization.md`

### Modified
- `src/features/business-settings/service.ts`
- `src/features/menu/service.ts`
- `src/app/api/business-settings/route.ts`
- `src/app/api/menu/route.ts`
- `src/app/api/admin/business-settings/route.ts`
- `src/app/api/admin/categories/route.ts`
- `src/app/api/admin/categories/[id]/route.ts`
- `src/app/api/admin/products/route.ts`
- `src/app/api/admin/products/[id]/route.ts`
- `src/features/auth/auth.ts`
- `src/features/reports/service.ts`
- `src/features/staff-management/service.ts`
- `src/features/orders/kitchen-service.ts`
- `src/features/orders/components/kitchen-dashboard.tsx`
- `src/features/staff/components/staff-dashboard-overview.tsx`

---

## 3. Before / After Query Counts (Verified From Code)

| Operation | Before | After | Reduction |
|---|---:|---:|---:|
| `getAdminReport()` | 7 queries | 5 queries | **-29%** |
| `listAdminStaff()` | 6 queries | 3 queries | **-50%** |
| `listKitchenOrders()` (incremental `updatedAfter` poll) | 2 queries | 1 query | **-50%** |
| SSR `getCurrentUser()` on `/admin`, `/admin/tables`, `/kitchen`, `/staff` | 2 queries (layout + page) | 1 query (React `cache()`) | **-50%** |
| `StaffDashboardOverview` active tables fetch payload | Up to 100 table rows | 1 table row + exact `total` | **Up to -99% rows** |
| `getPublicBusinessSettings()` & `getPublicMenu()` (inside Next.js runtime) | 1 query per request | Cached with tag invalidation | *Requires runtime measurement* |

---

## 4. Verification & Test Results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Menu backend | `npm run test:menu` | **Passed** (5/5) |
| Business settings backend | `npm run test:business-settings` | **Passed** (3/3) |
| Auth backend | `npm run test:auth` | **Passed** (6/6) |
| Reports backend | `npm run test:reports` | **Passed** (3/3) |
| Staff management backend | `npm run test:staff-management` | **Passed** (3/3) |
| Kitchen tracking backend | `npm run test:kitchen` | **Passed** (4/4) |
| Orders backend | `npm run test:orders` | **Passed** (4/4) |
| Payments backend | `npm run test:payments` | **Passed** (4/4) |
| Kitchen UI | `npm run test:kitchen-ui` | **Passed** (4/4) |
| Reports UI | `npm run test:reports-ui` | **Passed** (5/5) |
| Menu UI | `npm run test:menu-ui` | **Passed** (4/4) |
| Admin Dashboard UI | `npm run test:admin-ui` | **Pre-existing failure** (3/4 passed; 1 assertion expects `['Main', 'Business']` instead of `['Main', 'Business', 'Administration']` — unrelated to Phase 20, not modified) |

---

## 5. Remaining Risks & Runtime Measurements Needed

- **Cache hit rate & invalidation timing (`API-1`):** Verified statically and with `node:test` fallback; actual Next.js `"use cache"` hit rates, `s-maxage` CDN effectiveness, and DB read reductions require measurement against a running production build (`npm run build && npm start` or staging).
- **Pre-existing test drift:** `tests/admin-dashboard-ui.test.ts` line 139 still expects only `['Main', 'Business']` navigation groups (predating the `'Administration'` group added for Staff Management & Account Settings).
- **Open sessions > 100 (`FE-1`):** `StaffDashboardOverview` keeps `pageSize: 100` for open sessions to compute `paymentNeededCount` accurately without adding a new backend summary endpoint. If a restaurant ever exceeds 100 simultaneous open tables, a dedicated summary count endpoint should be added.
- **Test script exit timing:** Because Phase 1 set `idleTimeoutMillis: 30_000` on the shared global `pg.Pool`, backend test scripts that use `getPrismaClient()` wait up to 30 seconds before Node exits unless the test closes the pool.
- **Deferred items (Phase 3 / Phase 4):** Missing composite DB indexes (`DB-2`), duplicate index cleanup (`DB-3`), expired-record cleanup (`DB-7`), R2/image compression (`ST-1`), lazy image loading (`FE-2`), and static asset deduplication (`ST-2`) were intentionally left untouched.
