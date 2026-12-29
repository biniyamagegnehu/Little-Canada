# Phase 19 — Critical Database & Server Resource Optimization

**Date:** 2026-12-29  
**Reference:** `docs/performance-optimization-audit.md` (Phase 1 items only)  
**Scope:** `DB-1`, `API-3`, `API-4`, `API-5`  
**Constraints respected:** No Prisma schema changes, no migrations, no Redis/paid infrastructure, no ETB/Brevo changes, no Git operations, no Phase 2+ optimizations.

---

## 1. Problems Confirmed

1. **`DB-1` — Production `PrismaClient` & `pg.Pool` leak (`src/lib/db/prisma.ts`)**  
   Previously, `globalForPrisma.prismaPool` and `globalForPrisma.prismaClient` were only assigned when `process.env.NODE_ENV !== "production"`. In production Node.js execution, every `getPrismaClient()` call created a new `pg.Pool` (default `max: 10`) and `PrismaClient` instance that were never reused or closed.
2. **`API-3` — Expensive Argon2id hashing before reset-token validation (`src/features/auth/password-reset.ts`)**  
   `completeAdminPasswordReset()` called `await hashPassword(newPassword)` (Argon2id, 19 MiB RAM) *before* checking whether the reset token existed, was unused, was unexpired, or belonged to an active `ADMIN`.
3. **`API-4` — Unbounded in-memory rate-limit `Map` (`src/features/auth/password-reset.ts`)**  
   `requestLog = new Map<string, number[]>()` filtered timestamps only when the same key was requested again. Inactive keys were never evicted, allowing unbounded memory growth.
4. **`API-5` — Missing `no-store` cache headers on customer order tracking (`src/app/api/orders/track/[token]/route.ts`)**  
   `GET /api/orders/track/[token]` returned JSON responses without `applyNoCacheHeaders()`, risking browser or proxy caching of live order statuses.

---

## 2. Files Modified / Added

### Modified
- `src/lib/db/prisma.ts`
- `src/features/auth/password-reset.ts`
- `src/app/api/orders/track/[token]/route.ts`

### Added
- `tests/phase-19-critical-resource-optimization.test.ts`
- `docs/phase-19-critical-resource-optimization.md`

---

## 3. Changes Implemented

### 3.1 PrismaClient & `pg.Pool` Lifecycle (`src/lib/db/prisma.ts`)
- Always caches `prismaPool` and `prismaClient` on `globalThis` across repeated calls in **both** development and production Node.js runtimes.
- Ensures `PrismaClient` consistently reuses the single shared `pg.Pool` and does not disconnect it per request.
- Added `buildPgPoolConfig(connectionString, env)` with conservative defaults and validated overrides:
  - `PG_POOL_MAX`: default **`5`** (clamped to `1..100`)
  - `PG_POOL_IDLE_TIMEOUT_MS`: default **`30_000`** ms (clamped to `1_000..600_000`)
  - `PG_POOL_CONNECTION_TIMEOUT_MS`: default **`5_000`** ms (clamped to `1_000..60_000`)
- Preserved the Cloudflare Workers / Hyperdrive comment path for future edge deployments.

### 3.2 Password-Reset Hashing Order (`src/features/auth/password-reset.ts`)
- Moved preliminary token lookup and checks **before** Argon2id hashing:
  1. Token exists (`findUnique` by SHA-256 `tokenHash`).
  2. Token is unused (`usedAt === null`).
  3. Token is unexpired (`expiresAt > now`).
  4. Account is active (`user.isActive === true`) and holds role `ADMIN`.
- Only after preliminary validation passes does `completeAdminPasswordReset()` call Argon2id (`hashPasswordFn`, defaulting to `hashPassword`).
- Preserved the transaction with atomic single-use `updateMany({ where: { id, usedAt: null, expiresAt: { gt: claimNow } } })`, generic error message (`INVALID_RESET_TOKEN_MESSAGE`), session revocation (`revokeAllUserSessions`), and audit logging.
- Password policy and Argon2id parameters (`memoryCost: 19_456`, `timeCost: 2`, `parallelism: 1`) remain unchanged.

### 3.3 Bounded Rate-Limit Map (`src/features/auth/password-reset.ts`)
- Replaced the raw `requestLog` `Map` with a dependency-free `BoundedRateLimiter` class:
  - `windowMs`: 15 minutes (`900_000` ms)
  - `maxRequests`: `5` per key per window
  - `maxKeys`: `2_000` stored keys maximum
  - `pruneInterval`: scans and removes expired entries every `100` checks (not on every request)
  - **Eviction strategy:** When `size >= maxKeys`, expired entries are pruned first; if still full, oldest-activity keys are evicted in O(1) via `Map` insertion order (`delete` + `set` refreshes active keys).
- Existing rate-limit enforcement (HTTP `429`) for active keys is preserved.

### 3.4 Customer Order Tracking Cache Headers (`src/app/api/orders/track/[token]/route.ts`)
- Applied existing `applyNoCacheHeaders()` to both successful (`200`) and error responses (`400`/`404`/`500`):
  - `Cache-Control: no-store, no-cache, must-revalidate, private`
  - `Pragma: no-cache`
  - `Vary: Cookie`
- Response body structure, error handling, and data exposure are unchanged.

---

## 4. Pool Configuration & Deployment Considerations

- `PG_POOL_MAX` is a **per-process** connection limit, **not** a global database limit.
- With `N` concurrent Node.js / serverless instances, maximum potential connections are `N × PG_POOL_MAX`.
- Example sizing guidance:
  - **Single low-resource container + free-tier Postgres (e.g., 20–60 max connections):** default `PG_POOL_MAX=5` leaves plenty of headroom for migrations, admin scripts, and brief overlaps during redeploys.
  - **Multiple serverless instances / autoscaling:** use a provider-managed connection pooler (e.g., PgBouncer / Supabase Transaction Pooler / Neon pooled URL) and keep `PG_POOL_MAX` small (e.g., `2–5`).

---

## 5. Rate-Limit Memory Strategy

- With `maxKeys = 2_000` and at most `5` timestamps per key, memory stays bounded to a few hundred KB even under randomized IP/email abuse.
- Periodic pruning every `100` checks avoids O(n) scans on normal requests.
- **Important limitation:** This rate limiter is strictly **per-process** in-memory state. It does not share counts across multiple instances and resets on process restart.

---

## 6. Verification & Test Results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Phase 1 tests | `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/phase-19-critical-resource-optimization.test.ts` | **Passed** (7/7 tests) |
| Forgot-password regression | `npm run test:forgot-etb` | **Passed** (4/4 tests) |

### Verified Cases
- Repeated `getPrismaClient()` calls return the exact same `PrismaClient` and `pg.Pool` instance with `NODE_ENV=production`.
- `buildPgPoolConfig()` applies conservative defaults, respects valid overrides, and falls back/clamps invalid values.
- `BoundedRateLimiter` enforces `429` limits on active keys, frees expired windows, prunes stale keys periodically, and never exceeds `maxKeys`.
- `completeAdminPasswordReset()` rejects invalid, expired, used, inactive-ADMIN, and non-ADMIN tokens with **`0` calls to Argon2id hashing**.
- Concurrent reset attempts (`Promise.allSettled`) allow **exactly 1** request to consume the token and revoke active staff sessions.
- `GET /api/orders/track/[token]` sets `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, and `Vary: Cookie` on both `200` and `404` responses.

---

## 7. Remaining Risks & Runtime Measurement Needed

- **Verified vs. expected:**
  - *Verified in tests:* singleton client/pool reuse, pool config bounds, pre-hash token rejection, single-use concurrency safety, bounded rate-limit map, and `no-store` tracking headers.
  - *Expected (requires production runtime measurement):* actual reduction in peak PostgreSQL `pg_stat_activity` connections, memory stability over multi-day uptime, and CPU reduction under invalid reset-token floods.
- **Multi-instance rate limiting:** If deployed across multiple Node.js instances, add platform/edge rate limiting in front of `/api/auth/forgot-password`.
- **Cloudflare Workers:** If deploying to Workers in the future, configure a per-request Hyperdrive/pool lifecycle rather than reusing a global `pg.Pool`.
- **Deferred items (Phase 2+):** Caching for `BusinessSettings` and public menu, report query consolidation, missing DB indexes, expired-row cleanup, image optimization/R2, and frontend over-fetching remain untouched for subsequent phases.
