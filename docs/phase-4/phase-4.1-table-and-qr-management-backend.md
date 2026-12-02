# Phase 4.1 — Table & QR Management Backend

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-02  
**Status:** Complete (Table management APIs, permanent QR identity, public verification, OpenAPI docs, and tests verified)

---

## 1. Database Model & Migration Status

- **Existing Model Reused:** `RestaurantTable` (`restaurant_tables`) in `prisma/schema.prisma`:
  - `id` (`cuid`), `tableNumber` (`String @unique`), `qrToken` (`String @unique`), `isActive` (`Boolean @default(true)`), `createdAt`, `updatedAt`, and `tableSessions TableSession[]` (`ON DELETE RESTRICT`).
- **Migration:** **None required.** The Phase 1.3 schema already contains all required fields, unique constraints, `isActive` index, and deletion restrictions.

---

## 2. Permanent QR Identity Design

- Implemented in `src/features/tables/qr.ts`:
  - `generatePublicQrToken()` uses `randomBytes(18).toString("base64url")` (144 bits / 24 URL-safe characters), ensuring non-sequential, unguessable public tokens distinct from database `id`s.
  - `buildTableQrUrl(qrToken)` constructs `${NEXT_PUBLIC_APP_URL}/t/${qrToken}` using the configured public app URL (never hardcoded localhost).
- `qrToken` is generated once at table creation (`createTable`) and is **never** modified during `updateTable` (renaming or deactivating/reactivating).

---

## 3. API Endpoints

### Admin / Staff Table Management (`TABLES_AND_SESSIONS` — `ADMIN`, `STAFF`)
- `GET /api/admin/tables` — Search by `tableNumber`, filter by `isActive`, paginate (`page`, `pageSize` max `100`).
- `POST /api/admin/tables` — Create table (`201`) with permanent `qrToken`; rejects duplicate `tableNumber` (`409`).
- `GET /api/admin/tables/[id]` — Retrieve table details (`200` / `404`).
- `PATCH /api/admin/tables/[id]` — Update `tableNumber` or `isActive` (`200` / `404` / `409`), preserving `qrToken`.
- `DELETE /api/admin/tables/[id]` — Delete unused table (`200` / `404`); blocks deletion (`409`) if `TableSession` history exists.

### Public QR Verification (Unauthenticated, Read-Only)
- `GET /api/tables/verify?qrToken=<token>` (also accepts `?qr=<token>`)
  - Active table -> `200 { tableNumber, isActive: true, canProceed: true, status: "ACTIVE" }`
  - Inactive table -> `200 { tableNumber, isActive: false, canProceed: false, status: "INACTIVE" }`
  - Unknown token -> `404 Not Found`
  - Missing/empty token -> `400 Bad Request`
  - Exposes zero database IDs, staff details, or session records.

---

## 4. Authorization & Swagger Updates

- All `/api/admin/tables*` endpoints enforce `requireRequestRole(request, ROLE_POLICIES.TABLES_AND_SESSIONS)` (`ADMIN`, `STAFF` allowed; `KITCHEN` -> `403`; unauthenticated -> `401`) and `assertSameOrigin(request)` on `POST`/`PATCH`/`DELETE`.
- Updated `src/lib/openapi/spec.ts` with `Admin Tables` and `Public Tables` tags, schemas, and endpoint documentation.

---

## 5. Tests Executed & Results

- `npm run test:tables` (`tests/tables.test.ts`): **4/4** passed (QR uniqueness & preservation across rename/toggle, CRUD/pagination/session-history delete block, public verification active/inactive/unknown/privacy, and `ADMIN`/`STAFF`/`KITCHEN` RBAC + CSRF).

---

## 6. Remaining Limitations

- QR code image rendering/download UI and `/admin/tables` management pages belong to Phase 4.2.
- Customer-facing `/t/[publicQrId]` page and active `TableSession` checks belong to Phase 5.
