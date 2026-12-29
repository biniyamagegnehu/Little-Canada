# Phase 21 — Database Index & Expired Record Optimization

**Date:** 2026-12-29  
**References:**
- `docs/performance-optimization-audit.md`
- `docs/phase-19-critical-resource-optimization.md`
- `docs/phase-20-application-performance-optimization.md`

**Scope:** `DB-2` (missing indexes), `DB-3` (redundant indexes), `DB-7` (safe expired-record cleanup)  
**Constraints respected:** No Redis or paid infrastructure, no ETB/Brevo changes, no UI redesign, no auth/RBAC/CSRF changes, no payment/order transaction changes, no Git operations, no Phase 4 image-storage or R2 work.

---

## 1. Database Inspection Findings

Inspected `prisma/schema.prisma`, existing migrations (`20261201094008_init`, `20261202174147_add_product_active_and_sort_order`), and live PostgreSQL indexes (`pg_indexes`) on `little_canada_dev`:

- **Partial unique index preserved:** `table_sessions_one_open_per_table_idx` (`ON table_sessions ("tableId") WHERE status = 'OPEN'`) was created in SQL migration and is untouched.
- **Confirmed redundant non-unique indexes (DB-3):**
  - `staff_sessions_tokenHash_idx` duplicated unique index `staff_sessions_tokenHash_key`.
  - `orders_trackingTokenHash_idx` duplicated unique index `orders_trackingTokenHash_key`.
  - `password_reset_tokens` had only `password_reset_tokens_tokenHash_key` (no duplicate).
- **Confirmed missing indexes (DB-2):**
  - `payments` lacked an index matching `WHERE status = 'PAID' AND paidAt >= ? AND paidAt < ?`.
  - `table_sessions` lacked indexes matching `WHERE openedAt >= ? AND openedAt < ?` and `WHERE status = 'CLOSED' AND closedAt >= ? AND closedAt < ?`.
  - `orders` lacked an index matching `WHERE status IN (...) AND updatedAt > ?`.

---

## 2. Candidate Index Final Status Table

| Table | Index Name | Columns | Type | Action | Final Status |
|---|---|---|---|---|---|
| `payments` | `payments_status_paidAt_idx` | `(status, paidAt)` | B-tree | **Added** | Verified in PostgreSQL |
| `table_sessions` | `table_sessions_openedAt_idx` | `(openedAt)` | B-tree | **Added** | Verified in PostgreSQL |
| `table_sessions` | `table_sessions_status_closedAt_idx` | `(status, closedAt)` | B-tree | **Added** | Verified in PostgreSQL |
| `orders` | `orders_status_updatedAt_idx` | `(status, updatedAt)` | B-tree | **Added** | Verified in PostgreSQL |
| `staff_sessions` | `staff_sessions_tokenHash_idx` | `(tokenHash)` | Non-unique B-tree | **Dropped** | Removed (unique `_key` intact) |
| `staff_sessions` | `staff_sessions_tokenHash_key` | `(tokenHash)` | Unique B-tree | **Kept** | Verified intact |
| `orders` | `orders_trackingTokenHash_idx` | `(trackingTokenHash)` | Non-unique B-tree | **Dropped** | Removed (unique `_key` intact) |
| `orders` | `orders_trackingTokenHash_key` | `(trackingTokenHash)` | Unique B-tree | **Kept** | Verified intact |
| `table_sessions` | `table_sessions_one_open_per_table_idx` | `(tableId) WHERE status='OPEN'` | Partial Unique | **Kept** | Verified intact |

---

## 3. Migration Details

- **Migration directory:** `prisma/migrations/20261229140000_phase_21_index_optimization/migration.sql`
- **Applied via:** `npx prisma migrate deploy` (followed by `npx prisma generate`)
- **SQL Summary:**
  - `DROP INDEX IF EXISTS "staff_sessions_tokenHash_idx";`
  - `DROP INDEX IF EXISTS "orders_trackingTokenHash_idx";`
  - `CREATE INDEX IF NOT EXISTS "table_sessions_openedAt_idx" ON "table_sessions"("openedAt");`
  - `CREATE INDEX IF NOT EXISTS "table_sessions_status_closedAt_idx" ON "table_sessions"("status", "closedAt");`
  - `CREATE INDEX IF NOT EXISTS "orders_status_updatedAt_idx" ON "orders"("status", "updatedAt");`
  - `CREATE INDEX IF NOT EXISTS "payments_status_paidAt_idx" ON "payments"("status", "paidAt");`
- **Safety confirmed:** No table drops, no column changes, no unique constraints dropped, no data deleted.

---

## 4. Safe Expired-Record Cleanup (`DB-7`)

### Implementation Files
- `src/lib/db/cleanup-expired.ts` — reusable, dependency-free `cleanupExpiredRecords(options, prismaClient)`
- `scripts/cleanup-expired.ts` — standalone script runnable via `npm run db:cleanup`
- `package.json` — added `"db:cleanup"` script

### Retention Policies & Eligibility Rules

| Model | Eligible When | Never Deletes |
|---|---|---|
| `IdempotencyRecord` | `"expiresAt" <= now` | Any record within its active 24h TTL window |
| `StaffSession` | `"expiresAt" <= now - 1 day` **OR** `("revokedAt" IS NOT NULL AND "revokedAt" <= now - 7 days)` | Active valid sessions, recently expired (<1d), recently revoked (<7d) |
| `PasswordResetToken` | `"expiresAt" <= now - 1 day` **OR** `("usedAt" IS NOT NULL AND "usedAt" <= now - 7 days)` | Unused unexpired tokens, recently expired (<1d), recently used (<7d) |

### Batching & Concurrency Protections
- **Default batch size:** `500` rows per table per run (clamped to `1..5000`).
- **Atomic SQL deletion:** Each table uses a CTE:
  ```sql
  WITH candidates AS (
    SELECT "id" FROM <table> WHERE <eligibility> ORDER BY "expiresAt" ASC LIMIT $batch FOR UPDATE SKIP LOCKED
  )
  DELETE FROM <table> AS t USING candidates AS c WHERE t."id" = c."id" AND <eligibility>
  ```
- `FOR UPDATE SKIP LOCKED` prevents concurrent cleanup runs from blocking or conflicting.
- Rechecking eligibility in the `DELETE` statement prevents deleting a row that changed between selection and deletion.
- Does not expose any raw token values or hashes.

### Execution Strategy
- **Never runs on HTTP requests** and does not add timers to serverless instances.
- Run manually or from an external scheduler (cron / GitHub Actions / platform scheduled task):
  ```powershell
  npm run db:cleanup
  ```

---

## 5. Query Plan Observations (`EXPLAIN`)

Approximate row counts in `little_canada_dev` during inspection: `orders`: 5, `payments`: 3, `table_sessions`: 1, `staff_sessions`: 21, `password_reset_tokens`: 6, `idempotency_records`: 7.

| Query | Before Migration | After Migration | Notes |
|---|---|---|---|
| Payment report (`PAID` + `paidAt` range) | `Seq Scan on payments` | `Seq Scan on payments` | Expected on 3-row table (1 heap page) |
| TableSession `openedAt` report | `Seq Scan on table_sessions` | `Seq Scan on table_sessions` | Expected on 1-row table |
| TableSession `CLOSED` + `closedAt` report | `Seq Scan on table_sessions` | `Seq Scan on table_sessions` | Expected on 1-row table |
| Kitchen incremental poll (`ACTIVE` + `updatedAt`) | `Seq Scan on orders` | `Seq Scan on orders` | Expected on 5-row table |
| `StaffSession.tokenHash` lookup | `Seq Scan on staff_sessions` | `Seq Scan on staff_sessions` | Expected on 21-row table |
| `Order.trackingTokenHash` lookup | `Seq Scan on orders` | `Seq Scan on orders` | Expected on 5-row table |

> **Important distinction:** All 4 new indexes are **created and verified in PostgreSQL**, and both redundant indexes are **dropped and verified removed**. On the tiny local development dataset, PostgreSQL correctly chooses `Seq Scan` because reading 1 heap page is cheaper than B-tree traversal. Actual index usage and runtime speedups require re-running `EXPLAIN (ANALYZE, BUFFERS)` once production tables grow beyond a few hundred/thousand rows.

---

## 6. Validation & Test Results

| Check | Command | Result |
|---|---|---|
| Prisma schema validation | `npx prisma validate` | **Passed** |
| Migration deploy | `npx prisma migrate deploy` | **Passed** (1 migration applied) |
| Prisma Client generate | `npx prisma generate` | **Passed** (80 ms) |
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Cleanup tests (DB-7) | `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/phase-21-database-cleanup.test.ts` | **Passed** (2/2) |
| Auth regression | `npm run test:auth` | **Passed** (6/6) |
| Reports regression | `npm run test:reports` | **Passed** (3/3) |
| Kitchen regression | `npm run test:kitchen` | **Passed** (4/4) |
| Forgot-password & ETB | `npm run test:forgot-etb` | **Passed** (4/4) |
| Orders & idempotency | `npm run test:orders` | **Passed** (4/4) |

### Verified Cleanup Cases
- Expired `IdempotencyRecord` removed; active record within 24h TTL preserved.
- Active `StaffSession`, recently expired (<1d), and recently revoked (<7d) preserved; expired (>1d) and revoked (>7d) deleted.
- Unused unexpired `PasswordResetToken` and recently used (<7d) preserved; expired (>1d) and used (>7d) deleted.
- Repeated cleanup is idempotent (`deleted.total === 0`).
- Batch limit (`batchSize: 2`) deletes at most 2 rows.
- Concurrent `Promise.all` cleanup calls complete safely without conflict or over-deleting.

---

## 7. Remaining Limitations & Next Steps

- Re-run `EXPLAIN (ANALYZE, BUFFERS)` in production/staging once tables grow to confirm index scan selection and actual latency gains.
- Configure an external daily/weekly cron (e.g., platform scheduled job or GitHub Actions) to execute `npm run db:cleanup` once deployed.
- Phase 4 items (`ST-1` R2/image compression, `FE-2` image lazy loading, `ST-2` duplicate static asset cleanup) remain untouched and ready for review.
