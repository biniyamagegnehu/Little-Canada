# Phase 1 Completion Report — Database and Infrastructure Foundation

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Architecture:** Modular Monolith (Next.js App Router + PostgreSQL + Prisma ORM 7)  
**Date:** 2026-12-01  
**Status:** Phase 1 Complete (1.1, 1.2, 1.3, and 1.4 verified)

---

## 1. Final Database Architecture

- **Database Engine:** PostgreSQL `18.6` (local Windows installation on `localhost:5432`, database `little_canada_dev`)
- **ORM & Driver:** Prisma ORM `7.10.1` (`prisma`, `@prisma/client`) with `@prisma/adapter-pg@7.10.1` and `pg@^8.23.1`
- **Generated Client Output:** `src/generated/prisma` (via `provider = "prisma-client"`)
- **Server-Only DB Access Layer:** `src/lib/db/prisma.ts` (`getPrismaClient()` with `globalThis` pooling singleton for local Node.js development)
- **Schema Design:** 11 core domain/infrastructure tables, 5 enums, PostgreSQL foreign keys, check constraints, a partial unique index, and 2 database-level integrity triggers.

---

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ StaffSession : "has"
    User ||--o{ TableSession : "opens / closes"
    User ||--o{ Payment : "records"
    User ||--o{ AuditLog : "performs"
    RestaurantTable ||--o{ TableSession : "hosts"
    TableSession ||--o{ Order : "contains"
    TableSession ||--o| Payment : "settled by"
    Category ||--o{ Product : "groups"
    Product ||--o{ OrderItem : "referenced by"
    Order ||--o{ OrderItem : "contains"

    User {
        string id PK
        string name
        string email UK
        string passwordHash
        UserRole role
        boolean isActive
        datetime createdAt
        datetime updatedAt
    }

    StaffSession {
        string id PK
        string userId FK
        string tokenHash UK
        datetime expiresAt
        datetime revokedAt
        datetime createdAt
    }

    RestaurantTable {
        string id PK
        string tableNumber UK
        string qrToken UK
        boolean isActive
        datetime createdAt
        datetime updatedAt
    }

    TableSession {
        string id PK
        string tableId FK
        TableSessionStatus status
        datetime openedAt
        datetime closedAt
        string openedById FK
        string closedById FK
    }

    Category {
        string id PK
        string name UK
        string description
        int sortOrder
        boolean isActive
    }

    Product {
        string id PK
        string categoryId FK
        string name
        string description
        decimal price
        string imageUrl
        boolean isAvailable
    }

    Order {
        string id PK
        string tableSessionId FK
        string orderNumber UK
        string trackingTokenHash UK
        OrderStatus status
        string notes
        datetime servedAt
        datetime cancelledAt
    }

    OrderItem {
        string id PK
        string orderId FK
        string productId FK
        string productNameSnapshot
        decimal unitPriceSnapshot
        int quantity
        decimal lineTotal
    }

    Payment {
        string id PK
        string tableSessionId UK
        decimal amount
        PaymentMethod method
        PaymentStatus status
        string reference
        string recordedById FK
        datetime paidAt
    }

    IdempotencyRecord {
        string id PK
        string idempotencyKey UK
        string requestHash
        json responseData
        datetime expiresAt
    }

    AuditLog {
        string id PK
        string userId FK
        string action
        string entityType
        string entityId
        json metadata
        datetime createdAt
    }
```

---

## 3. Complete Entity Descriptions

1. **`User` (`users`):** Staff and administrators (`ADMIN`, `STAFF`, `KITCHEN`). Stores `passwordHash` only, unique `email`, and `isActive` status.
2. **`StaffSession` (`staff_sessions`):** Authenticated staff sessions storing unique `tokenHash`, `expiresAt`, and optional `revokedAt`.
3. **`RestaurantTable` (`restaurant_tables`):** Physical café tables with unique `tableNumber` and permanent unique `qrToken`.
4. **`TableSession` (`table_sessions`):** Active or historical dining session for a table (`OPEN` / `CLOSED`), linked to opening and closing staff users.
5. **`Category` (`categories`):** Menu categories with unique `name`, `sortOrder`, and `isActive`.
6. **`Product` (`products`):** Menu items belonging to a `Category`, using `DECIMAL(10,2)` for `price` and `isAvailable` for toggling availability without affecting historical orders.
7. **`Order` (`orders`):** Individual customer submissions routed to the kitchen, with unique `orderNumber`, unique `trackingTokenHash`, `OrderStatus`, and `servedAt`/`cancelledAt` timestamps.
8. **`OrderItem` (`order_items`):** Line items within an `Order`, storing `productNameSnapshot`, `unitPriceSnapshot` (`DECIMAL(10,2)`), `quantity`, and `lineTotal` (`DECIMAL(10,2)`).
9. **`Payment` (`payments`):** Single full offline payment recorded by staff per `TableSession`, with `amount` (`DECIMAL(10,2)`), `PaymentMethod`, `PaymentStatus`, and optional `reference`.
10. **`IdempotencyRecord` (`idempotency_records`):** Stores unique `idempotencyKey`, `requestHash`, JSON `responseData`, and `expiresAt` to prevent duplicate order submissions on retries.
11. **`AuditLog` (`audit_logs`):** Structured staff/system action history with nullable `userId`, `action`, `entityType`, `entityId`, and JSON `metadata`.

---

## 4. Entity Relationships & Deletion Rules

- `StaffSession.userId` -> `User.id` (`ON DELETE CASCADE`)
- `TableSession.tableId` -> `RestaurantTable.id` (`ON DELETE RESTRICT`)
- `TableSession.openedById` / `closedById` -> `User.id` (`ON DELETE SET NULL`)
- `Product.categoryId` -> `Category.id` (`ON DELETE RESTRICT`)
- `Order.tableSessionId` -> `TableSession.id` (`ON DELETE RESTRICT`)
- `OrderItem.orderId` -> `Order.id` (`ON DELETE CASCADE`)
- `OrderItem.productId` -> `Product.id` (`ON DELETE RESTRICT`)
- `Payment.tableSessionId` -> `TableSession.id` (`ON DELETE RESTRICT`, `@unique` 1:1)
- `Payment.recordedById` -> `User.id` (`ON DELETE RESTRICT`)
- `AuditLog.userId` -> `User.id` (`ON DELETE SET NULL`)

---

## 5. Enum Definitions

- **`UserRole`:** `ADMIN`, `STAFF`, `KITCHEN`
- **`TableSessionStatus`:** `OPEN`, `CLOSED`
- **`OrderStatus`:** `RECEIVED`, `PREPARING`, `READY`, `SERVED`, `CANCELLED`
- **`PaymentStatus`:** `PENDING`, `PAID`, `FAILED`, `REFUNDED`
- **`PaymentMethod`:** `CASH`, `CARD`, `MOBILE_TRANSFER`, `OTHER`

---

## 6. Database Constraints & Triggers

- **Partial Unique Index:** `table_sessions_one_open_per_table_idx` on `"table_sessions"("tableId") WHERE "status" = 'OPEN'` guarantees at most one active `OPEN` session per table.
- **Unique Constraints:** `users.email`, `staff_sessions.tokenHash`, `restaurant_tables.tableNumber`, `restaurant_tables.qrToken`, `categories.name`, `orders.orderNumber`, `orders.trackingTokenHash`, `payments.tableSessionId` (one payment per session), `idempotency_records.idempotencyKey`.
- **Check Constraints:**
  - `products_price_non_negative_chk`: `price >= 0`
  - `order_items_quantity_positive_chk`: `quantity > 0`
  - `order_items_unit_price_non_negative_chk`: `unitPriceSnapshot >= 0`
  - `order_items_line_total_non_negative_chk`: `lineTotal >= 0`
  - `payments_amount_positive_chk`: `amount > 0`
- **Triggers:**
  - `orders_require_open_session_trg`: Rejects `INSERT` into `orders` if the target `table_sessions` row is not `OPEN`.
  - `table_sessions_validate_closure_trg`: Rejects `OPEN -> CLOSED` transition on `table_sessions` if any order is not `SERVED`/`CANCELLED` or if no `PAID` payment exists.

---

## 7. Index Strategy

- **Kitchen & Session Queries:** `orders(status, createdAt)`, `orders(tableSessionId, createdAt)`, `table_sessions(tableId, status)`, `table_sessions(status, openedAt)`
- **Auth & Tracking Lookups:** `staff_sessions(tokenHash)`, `staff_sessions(userId)`, `staff_sessions(expiresAt)`, `orders(trackingTokenHash)`
- **Menu & Payments:** `categories(isActive, sortOrder)`, `products(categoryId, isAvailable)`, `products(isAvailable)`, `payments(status, createdAt)`, `payments(recordedById)`
- **Audit & Idempotency:** `idempotency_records(expiresAt)`, `audit_logs(entityType, entityId)`, `audit_logs(userId, createdAt)`, `audit_logs(createdAt)`

---

## 8. Migration History

- `20261201094008_init` (`prisma/migrations/20261201094008_init/migration.sql`): Initial creation of all 11 tables, 5 enums, indexes, foreign keys, check constraints, partial unique index, and integrity triggers. Applied cleanly to `little_canada_dev`.

---

## 9. Local Database Setup & Environment Variables

- **Local PostgreSQL:** Windows PostgreSQL `18.6` on `localhost:5432`, database `little_canada_dev`.
- **Environment Variables (`src/lib/config/env.ts`, `.env.example`):**
  - `DATABASE_URL`: Runtime connection URL (`@prisma/adapter-pg` + `pg`).
  - `DIRECT_URL`: Prisma CLI / migration connection URL (`prisma.config.ts`).
  - `.env*` files remain ignored by `.gitignore` (except `!.env.example`).

---

## 10. Database Commands

- `npm run db:format` — Format `prisma/schema.prisma`
- `npm run db:validate` — Validate `prisma/schema.prisma`
- `npm run db:generate` — Generate Prisma Client to `src/generated/prisma`
- `npm run db:test` — Execute `SELECT 1` connectivity check (`scripts/test-db.ts`)
- `npm run db:verify` — Run the 16-check schema & integrity verification suite (`scripts/verify-db-integrity.ts`)
- `npx prisma migrate status` / `npx prisma migrate deploy` — Inspect or apply migrations

---

## 11. Test Coverage & Verification Results

All 16 automated checks in `scripts/verify-db-integrity.ts` passed against `little_canada_dev` (with isolated test records cleaned up after the run):
- `SELECT 1` connectivity
- `User` creation & duplicate `email` rejection
- `RestaurantTable` creation & `TableSession` opening
- Partial unique index rejection of second `OPEN` session on the same table
- Multiple `Order` records on one `TableSession`
- `OrderItem` positive quantity check constraint & historical price snapshot preservation after updating `Product.price`
- `IdempotencyRecord` duplicate `idempotencyKey` rejection
- Invalid foreign-key rejection on `Order`
- Trigger rejection of `TableSession` closure with unfinished orders or without a `PAID` payment
- One-payment-per-session unique constraint enforcement
- Successful `TableSession` closure once orders are `SERVED` and payment is `PAID`
- Trigger rejection of new `Order` on a `CLOSED` session
- `AuditLog` creation with nullable `userId`

---

## 12. Remaining Infrastructure Risks & Production Compatibility Items

- **Cloudflare Workers Runtime:** `src/lib/db/prisma.ts` uses a Node.js `globalThis` singleton. Before deploying to Cloudflare Workers with `@opennextjs/cloudflare` and Supabase Transaction Pooler (`:6543?pgbouncer=true`), a per-request `Pool`/`PrismaClient` lifecycle (or Cloudflare Hyperdrive) must be implemented and tested.
- **OpenNext + Next.js 16 Flags:** Interaction of `cacheComponents: true` and `partialPrefetching: true` in `next.config.ts` with `@opennextjs/cloudflare` and Worker bundle size limits still requires a practical preview-deployment test.
- **Supabase & Cloudflare R2:** Production Supabase project and R2 bucket configuration are deferred to later phases.
