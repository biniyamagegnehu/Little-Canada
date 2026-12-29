-- Phase 21 — Database Index Optimization (DB-2 & DB-3)
-- 1. Drop verified redundant non-unique indexes duplicated by @unique constraints.
--    The unique indexes ("staff_sessions_tokenHash_key" and "orders_trackingTokenHash_key") remain intact.
DROP INDEX IF EXISTS "staff_sessions_tokenHash_idx";
DROP INDEX IF EXISTS "orders_trackingTokenHash_idx";

-- 2. Add missing composite/single-column indexes aligned with report and polling queries.
CREATE INDEX IF NOT EXISTS "table_sessions_openedAt_idx" ON "table_sessions"("openedAt");
CREATE INDEX IF NOT EXISTS "table_sessions_status_closedAt_idx" ON "table_sessions"("status", "closedAt");
CREATE INDEX IF NOT EXISTS "orders_status_updatedAt_idx" ON "orders"("status", "updatedAt");
CREATE INDEX IF NOT EXISTS "payments_status_paidAt_idx" ON "payments"("status", "paidAt");
