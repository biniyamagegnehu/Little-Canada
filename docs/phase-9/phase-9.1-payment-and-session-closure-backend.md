# Phase 9.1 — Payment and Table Session Closure Backend

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-04  
**Status:** Complete (Bill calculation, payment recording/retrieval APIs, session closure hardening, OpenAPI docs, and verification tests complete)

---

## 1. Existing Schema Reused & Migration Status

- Reused `Payment`, `TableSession`, `Order`, `OrderItem`, `RestaurantTable`, `User`, `IdempotencyRecord`, and `AuditLog` from `prisma/schema.prisma`.
- Reused existing PostgreSQL constraints and triggers from `prisma/migrations/20261201094008_init/migration.sql`:
  - `payments_tableSessionId_key` (`UNIQUE` 1:1 constraint enforcing at most one `Payment` per `TableSession`).
  - `payments_amount_positive_chk` (`CHECK ("amount" > 0)`).
  - `table_sessions_validate_closure_trg` (prevents `OPEN -> CLOSED` transition unless all orders are `SERVED` or `CANCELLED` and a `PAID` payment exists).
  - `orders_require_open_session_trg` (prevents inserting new `Order` rows onto a `CLOSED` session).
- **No database migrations were required.**

---

## 2. Payment & Bill Calculation Behavior

Implemented in `src/features/payments/` (`types.ts`, `schemas.ts`, `service.ts`):

- **Server-side authoritative calculation (`calculateSessionBillFromOrders`):**
  - Uses `Prisma.Decimal` arithmetic exclusively (zero JavaScript floating-point arithmetic).
  - Reads persisted `OrderItem.productNameSnapshot`, `OrderItem.unitPriceSnapshot`, `OrderItem.quantity`, and `OrderItem.lineTotal`. Never recalculates historical orders from current `Product.price`.
  - Sums all non-`CANCELLED` orders belonging to the `TableSession` into `totalAmountDue`.
  - Marks `CANCELLED` orders with `includedInBill: false` and excludes them from `totalAmountDue`.
- **Single full offline payment rule:**
  - Supports `PaymentMethod` values defined in `prisma/schema.prisma`: `CASH`, `CARD`, `MOBILE_TRANSFER`, `OTHER`, plus an optional `reference` (`<= 120` chars).
  - Uses strict Zod validation (`recordPaymentSchema.strict()`) so client-supplied `amount`, `status`, `recordedById`, `tableSessionId`, or `paidAt` fields are rejected with `400 VALIDATION_ERROR`.
  - Records `status: "PAID"`, `amount: calculated.totalDecimal`, `recordedById: staffUserId`, and `paidAt: now`.
  - Rejects recording payment when `totalAmountDue <= 0.00` (e.g., empty or cancelled-only session) with `409 Conflict`, consistent with `payments_amount_positive_chk` (`amount > 0`).
  - Leaves `Order.status` and `TableSession.status` untouched when payment is recorded.

---

## 3. API Endpoints

### `GET /api/admin/table-sessions/[id]/payments`
- **Authorization:** `ROLE_POLICIES.PAYMENTS_AND_CLOSING` (`ADMIN`, `STAFF`; `KITCHEN` -> `403`, unauthenticated -> `401`).
- **Headers:** `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, `Vary: Cookie`.
- **Response (`200`):** Returns `{ bill: SessionBillSummaryDto }` containing `tableNumber`, session metadata, itemized `orders` (without `trackingTokenHash`), `payableOrderCount`, `cancelledOrderCount`, `unfinishedOrderCount`, `totalAmountDue`, `paymentStatus` (`UNPAID` or `PaymentStatus`), `canRecordPayment`, `canCloseSession`, and `payment` (`RecordedPaymentDto | null`).

### `POST /api/admin/table-sessions/[id]/payments`
- **Authorization & Security:** `assertSameOrigin(request)` + `ROLE_POLICIES.PAYMENTS_AND_CLOSING` (`ADMIN`, `STAFF`) + `no-store` cache headers.
- **Request Body:** `{ method: "CASH" | "CARD" | "MOBILE_TRANSFER" | "OTHER", reference?: string | null }`.
- **Optional Safe Retry (`Idempotency-Key` header):** When supplied (`8–128` chars), identical retries replay the recorded payment (`200`) without creating a second payment or overwriting it; mismatched payloads on the same key return `409 Conflict`.
- **Response (`201` / `200` replay):** Returns `{ payment: RecordedPaymentDto, bill: SessionBillSummaryDto }`.
- **Rejections:** `400` on invalid input/key, `401` unauthenticated, `403` forbidden/CSRF, `404` session not found, `409` if session is `CLOSED`, payment already exists, or `totalAmountDue <= 0.00`.

### `POST /api/admin/table-sessions/[id]/close`
- **Extended from Phase 5.1:**
  - Updated route authorization from `ROLE_POLICIES.TABLES_AND_SESSIONS` to `ROLE_POLICIES.PAYMENTS_AND_CLOSING` (`ADMIN`, `STAFF` — identical allowed role set, semantically aligned with payments & closure) and added `no-store` cache headers (`src/app/api/admin/table-sessions/[id]/close/route.ts`).
  - Hardened `closeTableSession` (`src/features/table-sessions/service.ts`) to lock the `table_sessions` row with `SELECT ... FOR UPDATE` before checking orders and payment, ensuring clean `409 Conflict` serialization against concurrent order submissions, payment recording, and closure attempts.
  - Preserved all Phase 5.1 closure prerequisites: session must be `OPEN`, zero orders outside `SERVED` / `CANCELLED`, and `payment.status === "PAID"`.

---

## 4. Transaction, Concurrency & Audit Logging

- **Consistent Lock Ordering:** `submitCustomerOrder`, `recordSessionPayment`, and `closeTableSession` all lock the parent `table_sessions` row (`SELECT ... FOR UPDATE`) first before reading/writing `orders`, `payments`, or `idempotency_records`, preventing deadlocks and dirty reads.
- **Duplicate-Payment & Double-Close Protection:**
  - `payments_tableSessionId_key` unique constraint + `FOR UPDATE` row lock guarantee concurrent payment attempts resolve to `[201, 409]`.
  - Conditional `updateMany({ where: { id: sessionId, status: "OPEN" } })` + `FOR UPDATE` row lock guarantee concurrent closure attempts resolve to `[200, 409]`.
- **Audit Logging (`AuditLog`):**
  - `PAYMENT_RECORDED` (`entityType: "Payment"`, `entityId: payment.id`) with `{ tableSessionId, tableId, paymentId, amount, method, status, reference?, staffUserId }`.
  - `TABLE_SESSION_CLOSED` (`entityType: "TableSession"`, `entityId: sessionId`) with `{ tableSessionId, tableId, paymentId, amount, method, closedAt, staffUserId }`.
  - No credentials, session tokens, or tracking tokens are logged.

---

## 5. OpenAPI Documentation

Updated `src/lib/openapi/spec.ts`:
- Added `Admin Payments` tag.
- Added schemas: `RecordPaymentRequest`, `RecordedPayment`, `BillOrderItem`, `BillOrderSummary`, `SessionBillSummary`.
- Documented `GET /api/admin/table-sessions/{id}/payments`, `POST /api/admin/table-sessions/{id}/payments`, and updated `POST /api/admin/table-sessions/{id}/close`.

---

## 6. Verification Results

All checks were executed against the real local PostgreSQL database (`little_canada_dev`) and codebase after the final code changes:

- **Payment & Closure Tests (`npm run test:payments` — `tests/payments.test.ts`):** **4/4** passed
- **Table Session Tests (`npm run test:sessions`):** **3/3** passed
- **Order Tests (`npm run test:orders`):** **4/4** passed
- **Kitchen & Tracking Tests (`npm run test:kitchen`):** **4/4** passed
- **Authentication & Security Tests:** `test:auth` (**6/6**), `test:auth-api` (**5/5**), `test:rbac` (**3/3**), `test:security` (**4/4**) passed
- **Table & Menu Regression Tests:** `test:tables` (**4/4**), `test:menu` (**5/5**) passed
- **UI Regression Tests:** `test:sessions-ui` (**7/7**), `test:orders-ui` (**5/5**), `test:kitchen-ui` (**4/4**), `test:tables-ui` (**5/5**), `test:menu-ui` (**4/4**) passed
- **Typegen, TypeScript, Lint & Build:**
  - `npx next typegen` — passed
  - `npx tsc --noEmit` — passed
  - `npm run lint` — passed (`0` errors)
  - `npm run build` — passed (after clearing stale `.next` cache; compiled and built all routes cleanly)

---

## 7. Known Limitations

1. **Zero-Dollar / All-Cancelled Session Closure:** Because PostgreSQL enforces `payments_amount_positive_chk` (`amount > 0`) and `table_sessions_validate_closure_trg` requires a `PAID` payment row on closure, a session with `$0.00` payable total (zero orders or only `CANCELLED` orders) cannot have a `Payment` recorded (`409 Conflict`) and cannot be closed without a future zero-bill/waived-closure rule or migration.
2. **Frontend Deferred to Phase 9.2:** Payment recording and session closure UI screens are out of scope for Phase 9.1 and will be implemented in Phase 9.2.
3. **Single Full Offline Payment Only:** Split payments, partial payments, refunds, and online payment gateway integrations are out of scope for this release.
