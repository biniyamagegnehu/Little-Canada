# Phase 7.1 — Order Processing and Tracking Backend

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-04  
**Status:** Complete (Customer tracking API, kitchen order listing & polling support, atomic status transitions & audit logging, OpenAPI docs, and tests verified)

---

## 1. Existing Schema Reused & Migration Status

- Reused `Order`, `OrderItem`, `TableSession`, `RestaurantTable`, `User`, and `AuditLog` from `prisma/schema.prisma`, along with existing `orders_status_createdAt_idx`, `orders_trackingTokenHash_idx`, `orders_tableSessionId_createdAt_idx`, and `audit_logs` indexes.
- Reused `Order.servedAt`, `Order.cancelledAt`, and `AuditLog` (`userId`, `action`, `entityType`, `entityId`, `metadata`) to record every status transition and optional cancellation reason.
- **No schema changes or migrations were required.**

---

## 2. Customer Order Tracking (`GET /api/orders/track/[token]`)

- Public endpoint (`src/app/api/orders/track/[token]/route.ts` -> `trackCustomerOrderByToken` in `src/features/orders/kitchen-service.ts`).
- Validates `token` format (`16–128` chars, `[A-Za-z0-9_-]+` -> `400` on invalid format), hashes via `hashTrackingToken(token)` (SHA-256), and looks up `orders.trackingTokenHash` (`404` when not found, never echoing the token).
- Returns only customer-safe fields: `orderNumber`, `tableNumber`, `status`, `items` (`productName`, `quantity`), `totalAmount`, `createdAt`, `updatedAt`, `servedAt`, `cancelledAt`. Never exposes `id`, `tableId`, `tableSessionId`, `trackingToken`, `trackingTokenHash`, staff IDs, or payment records.

---

## 3. Kitchen Order Retrieval (`GET /api/kitchen/orders`)

- Protected by `requireRequestRole(request, ROLE_POLICIES.ORDERS_VIEW)` (`ADMIN`, `STAFF`, `KITCHEN` allowed; unauthenticated -> `401`).
- Supports `status` (`ACTIVE` default: `RECEIVED | PREPARING | READY`, `ALL`, or specific `OrderStatus`), `tableId`, `tableNumber`, `updatedAfter` (ISO timestamp for incremental polling), `sort` (`asc` FIFO default or `desc`), `page`, and `limit` (max `100`).
- Returns `{ items, pagination, serverTime }` without exposing `trackingToken` or `trackingTokenHash`.

---

## 4. Kitchen Status Transitions & Concurrency (`PATCH /api/kitchen/orders/[id]/status`)

- Protected by `assertSameOrigin(request)` and `requireRequestRole(request, ROLE_POLICIES.KITCHEN_OPERATIONS)` (`ADMIN`, `KITCHEN` allowed; `STAFF` -> `403`).
- Validates strict body `{ status, reason? }` via `updateOrderStatusSchema` (`src/features/orders/schemas.ts`).
- Enforces `ALLOWED_ORDER_TRANSITIONS` (`src/features/orders/status-transitions.ts`):
  - `RECEIVED` → `PREPARING`, `CANCELLED`
  - `PREPARING` → `READY`, `CANCELLED`
  - `READY` → `SERVED`
  - `SERVED` / `CANCELLED` → terminal (`409 Conflict`)
- Uses `prisma.$transaction` with atomic conditional `tx.order.updateMany({ where: { id, status: existing.status } })` (`409 Conflict` if another device updated the order concurrently) and writes an `AuditLog` entry (`ORDER_STATUS_UPDATED` / `ORDER_CANCELLED` with `{ fromStatus, toStatus, reason? }`).
- Keeps `Payment` status and `TableSession` status completely separate and untouched.

---

## 5. OpenAPI Updates

- Updated `src/lib/openapi/spec.ts` with `Kitchen` tag, `CustomerOrderTracking`, `KitchenOrderSummary`, `UpdateOrderStatusRequest`, `GET /api/orders/track/{token}`, `GET /api/kitchen/orders`, and `PATCH /api/kitchen/orders/{id}/status` (without real tracking tokens or hashes in examples).

---

## 6. Verification Results

- `npx next typegen` — passed
- `npx tsc --noEmit` — passed
- `npm run lint` — passed (`0` errors, `0` warnings)
- `npm run test:kitchen` (`tests/kitchen-tracking.test.ts`) — **4/4** passed
- `npm run test:orders` (`tests/orders.test.ts`) — **4/4** passed
- `npm run test:sessions` (`tests/table-sessions.test.ts`) — **3/3** passed
- `npm run test:tables` (`tests/tables.test.ts`) — **4/4** passed
- `npm run test:menu` (`tests/menu.test.ts`) — **5/5** passed
- `npm run test:auth` (`tests/auth.test.ts`) — **6/6** passed
- `npm run test:rbac` (`tests/authorization.test.ts`) — **3/3** passed
- `npm run test:security` (`tests/security-integration.test.ts`) — **4/4** passed
- `npm run build` — passed (28/28 routes compiled and built, including `ƒ /api/orders/track/[token]`, `ƒ /api/kitchen/orders`, and `ƒ /api/kitchen/orders/[id]/status`)

---

## 7. Known Limitations

- Kitchen dashboard UI and customer order tracking UI are deferred to Phase 7.2.
- Payment recording and table-session closure are deferred to Phase 9 and remain separate from order status transitions.
