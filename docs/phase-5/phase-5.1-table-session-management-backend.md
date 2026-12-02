# Phase 5.1 — Table Session Management Backend

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-02  
**Status:** Complete (Table session APIs, transaction/concurrency guards, OpenAPI docs, and tests verified)

---

## 1. Existing Schema Reused & Migration Status

- Reused `TableSession`, `RestaurantTable`, `Order`, `Payment`, and `User` from `prisma/schema.prisma`.
- Reused PostgreSQL integrity constraints from `prisma/migrations/20261201094008_init/migration.sql`:
  - Partial unique index `table_sessions_one_open_per_table_idx` on `table_sessions("tableId") WHERE status = 'OPEN'`
  - Trigger `orders_require_open_session_trg` (blocks new orders on closed sessions)
  - Trigger `table_sessions_validate_closure_trg` (blocks closing unless all orders are `SERVED`/`CANCELLED` and a `PAID` payment exists)
- **No schema changes or migrations were required.**

---

## 2. Session Lifecycle & Business Rules

- Implemented in `src/features/table-sessions/service.ts`:
  - `openTableSession(input, staffUserId)`: Verifies table exists (`404`) and `isActive === true` (`409` if inactive), checks for an existing `OPEN` session (`409`), creates `TableSession` with `openedById = staffUserId`, and maps `P2002` from the partial unique index to `409 Conflict` under concurrent requests.
  - `closeTableSession(sessionId, staffUserId)`: Verifies session exists (`404`) and is `OPEN` (`409` if already `CLOSED`), verifies zero unfinished orders (`RECEIVED`, `PREPARING`, `READY` -> `409`), verifies `payment.status === "PAID"` (`409` if missing or unpaid), and executes an atomic `updateMany({ where: { id: sessionId, status: "OPEN" } })` (`409` if a concurrent request closed it first).

---

## 3. API Endpoints (`TABLES_AND_SESSIONS` — `ADMIN`, `STAFF`)

- `GET /api/admin/table-sessions` — Filter by `status`, `tableId`, `search` (table number), sort by `openedAt` (`asc`/`desc`), paginate (`page`, `pageSize` max `100`).
- `POST /api/admin/table-sessions` — Open a new session (`{ tableId }` -> `201`).
- `GET /api/admin/table-sessions/[id]` — Retrieve session details, orders (without `trackingTokenHash`), and payment summary (`200` / `404`).
- `POST /api/admin/table-sessions/[id]/close` — Transactionally close an `OPEN` session (`200` / `404` / `409`).

All state-changing endpoints enforce `assertSameOrigin(request)` and derive `openedById`/`closedById` strictly from the authenticated server-side session.

---

## 4. Payment Dependency & Limitations

- Payment creation APIs are not yet implemented (deferred to a later phase). `closeTableSession` checks the real `Payment` record (`status === "PAID"`) and rejects closure with `409 Conflict` when no `PAID` payment exists—never bypassing the rule or creating fake payments.
- Table-session management frontend UI belongs to Phase 5.2.

---

## 5. Tests Executed & Results

- `npm run test:sessions` (`tests/table-sessions.test.ts`): **3/3** test suites (covering all 19 required scenarios: open/inactive/duplicate/reopen, opener/closer attribution, list/detail/400/404, unfinished order & unpaid closure blocks, concurrent open & close races, `ADMIN`/`STAFF` vs `KITCHEN`/unauth RBAC, CSRF, and historical preservation) passed.
