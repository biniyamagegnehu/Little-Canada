# Little Canada — Free-Tier Resource Usage Audit

**Audit Date:** 2026-12-29  
**Audit Mode:** Strictly read-only (no code, schema, migrations, records, polling intervals, dependencies, or Git state modified)  
**Target Workload:** 100–120 customers/day (plus a busier 150 customers/day scenario)  
**Target Infrastructure:**
- Cloudflare Workers Free (100,000 requests/day, 10 ms CPU/invocation)
- Supabase PostgreSQL Free (500 MB database, 5 GB cached / 5 GB uncached egress)
- Cloudflare R2 (product images — zero egress to end users once configured)

---

## 1. Current Infrastructure Configuration (No Secrets)

- **Configured database:** Local PostgreSQL (`localhost`, **PostgreSQL 18.7**). Production Supabase is **not** configured in this environment, so storage numbers below are exact measurements from the local dev DB, and growth projections are clearly labeled modeled scenarios.
- **Cloudflare Workers / R2 deployment:** Code-ready storage adapter exists (Phase 22.4), but no `wrangler.toml` / `@opennextjs/cloudflare` deployment adapter or live R2 bucket is configured yet.
- **Email:** Brevo transactional email (ADMIN forgot password only; negligible volume).

---

## 2. Audit 1 — Order-Related Database Structure

| Model | Purpose | Relationships | Retained After Completion? | Required for Reports / Integrity? | FK Delete Behavior |
|---|---|---|---|---|---|
| `TableSession` | Tracks a dining visit for a table (`OPEN`/`CLOSED`) | `table` (N:1), `openedBy`/`closedBy` (N:1 nullable), `orders` (1:N), `payment` (1:1) | **Yes** | **Yes** (session counts, avg duration) | `table`: `Restrict`; users: `SetNull` |
| `Order` | Customer order header, status, tracking token hash | `tableSession` (N:1), `items` (1:N) | **Yes** | **Yes** (order volume, status stats, bills) | `tableSession`: `Restrict` |
| `OrderItem` | Immutable line-item snapshot (name, unit price, qty, line total) | `order` (N:1), `product` (N:1) | **Yes** | **Yes** (bill accuracy, historical product protection) | `order`: `Cascade`; `product`: `Restrict` |
| `Payment` | Single full authoritative `PAID` payment per session | `tableSession` (1:1 unique), `recordedBy` (N:1) | **Yes** | **Yes** (authoritative revenue & payment-method reports) | `tableSession`: `Restrict`; `recordedBy`: `Restrict` |
| `IdempotencyRecord` | Prevents duplicate order/payment submissions (24 h TTL) | Standalone | **No** (prunable after `expiresAt`) | No (safe after 24 h TTL via `npm run db:cleanup`) | None |
| `AuditLog` | Records status updates, cancellations, payments, closures, staff/settings changes | `user` (N:1 nullable) | **Yes** | **Compliance/Audit** (not used in financial charts) | `user`: `SetNull` |

> **Deleting orders is unsafe:** `Order` / `OrderItem` / `Payment` / `TableSession` are tightly linked with `onDelete: Restrict` and directly power revenue reports, session duration analytics, and historical product deletion protection. **Do NOT delete orders after 7 days.**

---

## 3. Audit 2 — Actual Database Storage (Local Dev PostgreSQL 18.7)

Measured using exact `pg_database_size()`, `pg_relation_size()`, `pg_indexes_size()`, `pg_total_relation_size()`, and exact `COUNT(*)` queries:

- **Total database size:** **9,942 KB (~9.7 MB)** (`10,180,287` bytes)
- **Order-related tables subtotal** (`orders`, `order_items`, `payments`, `table_sessions`, `idempotency_records`, `audit_logs`): **680.0 KB** (`57,344 B` heap + `442,368 B` indexes + TOAST/FSM overhead)

| Table | Exact Rows | Heap | Indexes | Total |
|---|---:|---:|---:|---:|
| `table_sessions` | 4 | 8 KB | 96 KB | 144 KB |
| `orders` | 5 | 8 KB | 96 KB | 144 KB |
| `audit_logs` | 62 | 24 KB | 64 KB | 128 KB |
| `products` | 5 | 8 KB | 64 KB | 112 KB |
| `restaurant_tables` | 1 | 8 KB | 64 KB | 112 KB |
| `staff_sessions` | 12 | 8 KB | 64 KB | 112 KB |
| `categories` | 1 | 8 KB | 48 KB | 96 KB |
| `users` | 3 | 8 KB | 48 KB | 96 KB |
| `payments` | 4 | 8 KB | 80 KB | 96 KB |
| `order_items` | 5 | 8 KB | 48 KB | 96 KB |
| `password_reset_tokens` | 9 | 8 KB | 64 KB | 80 KB |
| `idempotency_records` | 0 | 0 B | 48 KB | 72 KB |
| `business_settings` | 1 | 16 KB | 16 KB | 64 KB |
| `_prisma_migrations` | 3 | 8 KB | 16 KB | 32 KB |

*(Every non-empty table currently fits in 1–3 heap pages of 8 KB each; index sizes reflect minimum B-tree page allocations rather than per-row scaling.)*

### Safe Read-Only SQL for Checking Production Supabase Later
```sql
SELECT pg_size_pretty(pg_database_size(current_database())) AS total_db_size;

SELECT
  c.relname AS table_name,
  n_live_tup AS approx_rows,
  pg_size_pretty(pg_relation_size(c.oid)) AS heap_size,
  pg_size_pretty(pg_indexes_size(c.oid)) AS index_size,
  pg_size_pretty(pg_total_relation_size(c.oid)) AS total_size
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY pg_total_relation_size(c.oid) DESC;
```

---

## 4. Audit 3 — Order Growth Estimation (Modeled Scenarios)

Because the local dev database only contains 5 orders, growth is modeled across three honest byte-per-order scenarios (covering `Order` + ~2.5 `OrderItem` + ~1 `TableSession` + ~1 `Payment` + ~2 `AuditLog` entries, including indexes & modest bloat, assuming `npm run db:cleanup` prunes expired `IdempotencyRecord` / `StaffSession` / `PasswordResetToken` rows).

Assumed usable database allowance on Supabase Free after ~25 MB baseline/catalog overhead: **~475 MB**.

| Scenario | Orders/Day | Orders/Month (30d) | Orders/Year (365d) | Storage/Order | Growth/Month | Growth/Year | Est. Time to 500 MB |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Low footprint** | 120 | 3,600 | 43,800 | 2.5 KB | ~9.0 MB | ~109.5 MB | **~4.3 years** |
| **Mid footprint (likely)** | 120 | 3,600 | 43,800 | 4.0 KB | ~14.4 MB | ~175.2 MB | **~2.7 years** |
| **High footprint** | 120 | 3,600 | 43,800 | 7.0 KB | ~25.2 MB | ~306.6 MB | **~1.5 years** |
| **Busy mid (150/day)** | 150 | 4,500 | 54,750 | 4.0 KB | ~18.0 MB | ~219.0 MB | **~2.2 years** |

> **Key takeaway:** At 100–120 customers/day, **500 MB easily lasts 1.5–4+ years** before reaching capacity — even if every single order, item, payment, session, and audit log is retained permanently.

---

## 5. Audit 4 — Polling & API Workload (vs. 100,000 Workers Requests/Day)

### Existing Polling Mechanisms (Verified From Code)

| Endpoint | Component | Interval | Rate | Pauses on Hidden Tab? | Stops at Terminal State? | Incremental? | DB Queries / Poll |
|---|---|---|---|---|---|---|---|
| `GET /api/kitchen/orders` | `KitchenDashboard` | **10 s** | 6 req/min (360/hr) | **Yes** (`visibilityState`) | N/A (always-on queue) | **Yes** (`updatedAfter`) | **1** (count skipped!) |
| `GET /api/orders/track/[token]` | `CustomerOrderTracker` | **12 s** | 5 req/min | **Yes** (`visibilityState`) | **Yes** (`SERVED`/`CANCELLED`) | No (single-order lookup) | **1** (unique index) |

### Daily Worker Request Estimates
Assumptions:
- Opening hours: **13 hours/day** (Mon–Sat 7 AM–8 PM; Sun 9 hr).
- Customer order tracking: **20 minutes average** active tab time (`20 × 5 = 100 req/customer`, conservative upper bound).
- Non-polling requests (QR verify, cached menu, order submission, staff billing, public visitors): **~20 req/customer**.

| Scenario | Kitchen (13h) | Tracking (20m avg) | Non-Polling | Total / Day | % of 100k Free Limit |
|---|---:|---:|---:|---:|---:|
| **100 customers/day (1 kitchen tab)** | 4,680 | 10,000 | ~2,000 | **~16,680** | **16.7%** |
| **120 customers/day (1 kitchen tab)** | 4,680 | 12,000 | ~2,400 | **~19,080** | **19.1%** |
| **150 customers/day (1 kitchen tab)** | 4,680 | 15,000 | ~3,000 | **~22,680** | **22.7%** |
| **Peak stress (150 cust, 30m wait, 2 kitchen tabs)** | 9,360 | 22,500 | ~3,500 | **~35,360** | **35.4%** |

---

## 6. Audit 5 — Existing Optimization Status

| Optimization | Status | Where |
|---|---|---|
| Bounded `pg.Pool` + singleton `PrismaClient` | **Implemented** | `src/lib/db/prisma.ts` (Phase 19) |
| Public menu & business-settings caching (`"use cache"`, `cacheTag`, `Cache-Control`) | **Implemented** | `src/lib/cache/public-cache.ts` (Phase 20) |
| Per-request `getCurrentUser()` React `cache()` | **Implemented** | `src/features/auth/auth.ts` (Phase 20) |
| Consolidated admin report (7 → 5) & staff stats (6 → 3) queries | **Implemented** | `reports/service.ts`, `staff-management/service.ts` (Phase 20) |
| Incremental kitchen polling (skips `COUNT(*)`, visibility-aware) | **Implemented** | `kitchen-service.ts`, `kitchen-dashboard.tsx` (Phase 20) |
| Missing composite indexes & redundant index removal | **Implemented** | Phase 21 migration |
| Bounded expired-record cleanup (`npm run db:cleanup`) | **Implemented** | `src/lib/db/cleanup-expired.ts` (Phase 21) |
| Lazy image loading, static asset cleanup, R2 adapter, browser WebP compression | **Implemented** | Phases 22.1–22.5 |

---

## 7. Recommendations (Ranked by Actual Impact)

| Rank | Recommendation | Status | Impact |
|---|---|---|---|
| **1** | **Verify Cloudflare Workers runtime compatibility (Argon2id & Hyperdrive/pooled Supabase URL) before deploying** | **Necessary now (pre-launch)** | Native `argon2` C++ binding and persistent `pg.Pool` need verification on Workers' 10 ms CPU / runtime sandbox. This is the **real** launch blocker, not request volume. |
| **2** | **Provision Cloudflare R2 bucket & env vars** (already coded in Phase 22.4) | **Necessary now (pre-launch)** | Keeps product image egress and storage off Supabase Free / ephemeral disks. |
| **3** | **Schedule `npm run db:cleanup` weekly** (e.g., free GitHub Actions cron) | **Useful soon after launch** | Prevents unbounded accumulation of expired `idempotency_records`, `staff_sessions`, and `password_reset_tokens`. |
| **4** | **Archive/export old `audit_logs` only if approaching 400 MB** (~1.5–3+ years away) | **Useful later** | Preserves all financial/order records while controlling audit table size. |
| **5** | **Replace polling with WebSockets** | **Unnecessary** | Polling uses only ~17–23% of the 100k/day request limit; WebSockets add substantial complexity (Durable Objects / paid tiers) with minimal benefit here. |
| **6** | **Delete orders after 7 days** | **Unnecessary & harmful** | Breaks reports, revenue reconciliation, and order integrity while saving negligible space (~15 MB/month). |

---

## 8. Final Conclusion

**Yes — the current optimized Little Canada implementation can comfortably handle 100–120 customers/day (and even 150+/day) on the planned free-tier infrastructure:**
- **Cloudflare Workers requests:** ~16.7k–19.1k/day (**~17–19%** of the 100,000/day free limit).
- **Supabase PostgreSQL storage (500 MB):** Estimated **1.5–4.3 years** of headroom with full permanent retention of orders, items, payments, and sessions.
- **First real bottleneck to address:** **Cloudflare Workers runtime compatibility** (specifically verifying native `argon2` + PostgreSQL connection pooling via Hyperdrive/Supabase Pooler within the 10 ms CPU limit), followed by **database storage in ~2–3 years** once historical orders and `audit_logs` accumulate.
