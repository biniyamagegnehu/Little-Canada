# Phase 6.1 — Customer Ordering Backend

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-03  
**Status:** Complete (Public QR/session verification, `POST /api/orders`, idempotency, tracking tokens, concurrency locks, OpenAPI docs, and tests verified)

---

## 1. Existing Schema Reused & Migration Status

- Reused `RestaurantTable`, `TableSession`, `Product`, `Category`, `Order`, `OrderItem`, and `IdempotencyRecord` from `prisma/schema.prisma`.
- Reused PostgreSQL integrity constraints from `prisma/migrations/20261201094008_init/migration.sql`, including `orders_require_open_session_trg` (blocks inserting orders onto non-`OPEN` sessions).
- **No schema changes or migrations were required.**

---

## 2. Public QR Verification (`GET /api/tables/verify`)

- Extended `verifyPublicTable` in `src/features/tables/service.ts` and `PublicTableVerificationDto` in `src/features/tables/types.ts` to check for an `OPEN` `TableSession` without exposing database IDs, session IDs, or staff details:
  - Unknown QR token: `404 Not Found`
  - Missing/invalid QR token: `400 Bad Request`
  - Inactive table: `200` with `status: "INACTIVE"`, `isActive: false`, `hasOpenSession: false`, `canOrder: false`
  - Active table with no `OPEN` session: `200` with `status: "NO_OPEN_SESSION"`, `isActive: true`, `hasOpenSession: false`, `canOrder: false`
  - Active table with an `OPEN` session: `200` with `status: "AVAILABLE"`, `isActive: true`, `hasOpenSession: true`, `canOrder: true`

---

## 3. Customer Order Submission (`POST /api/orders`)

- Public endpoint (no staff authentication required) implemented in:
  - `src/app/api/orders/route.ts`
  - `src/features/orders/types.ts`
  - `src/features/orders/schemas.ts`
  - `src/features/orders/tracking.ts`
  - `src/features/orders/idempotency.ts`
  - `src/features/orders/service.ts`
- **Request:**
  - Header: `Idempotency-Key` (`8–128` chars, `[A-Za-z0-9._:-]+`)
  - Body (`.strict()` Zod validation; rejects unknown fields like `tableId`, `tableSessionId`, `price`, `totalAmount`, `status`, `trackingToken`, `staffId`, and rejects duplicate `productId`s):
    ```json
    {
      "qrToken": "<permanent-public-qr-token>",
      "items": [
        { "productId": "<product-id>", "quantity": 2 }
      ],
      "notes": "Extra napkins"
    }
    ```
- **Response (`201 Created` on creation, `200 OK` on idempotent replay):**
  - Returns `orderNumber`, `tableNumber`, `status` (`RECEIVED`), `notes`, `items` (`productName`, `quantity`, `unitPrice`, `lineTotal`), `totalAmount`, `createdAt`, and `trackingToken`.
  - Never returns `id`, `tableId`, `tableSessionId`, `staffId`, or `trackingTokenHash`.

---

## 4. Server-Side Validation, Pricing & Tracking Token Security

- Validates every `productId` against PostgreSQL: must exist (`404`), have `product.isActive && category.isActive` (`409`), and `product.isAvailable` (`409`).
- Computes `unitPrice`, `lineTotal`, and `totalAmount` strictly server-side using `Prisma.Decimal` and snapshots `productNameSnapshot` and `unitPriceSnapshot` into `OrderItem`.
- Generates a 256-bit CSPRNG `trackingToken` (`randomBytes(32).toString("base64url")`) and stores only its SHA-256 hex digest in `orders.trackingTokenHash`. Raw tracking tokens are never logged.

---

## 5. Idempotency & Concurrency Protections

- Scopes `IdempotencyRecord.idempotencyKey` per table (`order:${table.id}:${rawKey}`) with a 24-hour TTL and SHA-256 canonical `requestHash`.
- Encrypts the issued `trackingToken` with AES-256-GCM inside `IdempotencyRecord.responseData` so safe retries can restore the token if the response was interrupted without storing plaintext tracking tokens in PostgreSQL.
- Reusing the same key with a different payload returns `409 Conflict`.
- Concurrent duplicate requests racing on `idempotencyKey` (`P2002`) resolve to the committed record (`200 OK` replay or `409 Conflict`).
- Inside `prisma.$transaction`, `submitCustomerOrder` acquires `SELECT "id" FROM "table_sessions" WHERE "tableId" = $1 AND "status" = 'OPEN' LIMIT 1 FOR UPDATE` so session closure and order creation cannot race into an inconsistent state.

---

## 6. Public Security & OpenAPI

- `POST /api/orders` enforces `assertSameOrigin(request)`, strict Zod limits (`MAX_ORDER_ITEMS = 50`, `MAX_ITEM_QUANTITY = 50`), no staff auth requirement, and no forwarded-host trust.
- `src/lib/openapi/spec.ts` updated with `Public Orders` tag, `CreateOrderRequest`, `CustomerOrderSummary`, updated `PublicTableVerification`, and `POST /api/orders` (with no real tracking tokens in examples).

---

## 7. Verification Results

- `npx next typegen` — passed
- `npx tsc --noEmit` — passed
- `npm run lint` — passed (`0` errors, `0` warnings)
- `npm run test:orders` (`tests/orders.test.ts`) — **4/4** passed
- `npm run test:sessions` (`tests/table-sessions.test.ts`) — **3/3** passed
- `npm run test:tables` (`tests/tables.test.ts`) — **4/4** passed
- `npm run test:menu` (`tests/menu.test.ts`) — **5/5** passed
- `npm run test:auth` (`tests/auth.test.ts`) — **6/6** passed
- `npm run test:rbac` (`tests/authorization.test.ts`) — **3/3** passed
- `npm run test:security` (`tests/security-integration.test.ts`) — **4/4** passed
- `npm run build` — passed (26/26 routes compiled and built, including `ƒ /api/orders`)

---

## 8. Known Limitations

- Customer ordering frontend (`/t/[qrToken]`) and customer order tracking endpoints/UI are deferred to later phases.
- Kitchen order board and status updates are deferred to Phase 7, and payments to Phase 9.
