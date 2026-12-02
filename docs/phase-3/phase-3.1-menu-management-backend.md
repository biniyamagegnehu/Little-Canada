# Phase 3.1 — Menu Management Backend

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-02  
**Status:** Complete (Menu models, services, public & admin APIs, OpenAPI docs, and automated tests verified)

---

## 1. Backend Architecture

Menu management lives under `src/features/menu/`:

- `src/features/menu/types.ts` — Explicit DTOs for admin categories/products, pagination metadata, and the customer-facing public menu.
- `src/features/menu/schemas.ts` — Zod validation schemas for category/product payloads, positive 2-decimal monetary prices (`priceSchema`), image URLs, IDs, and bounded list query parameters (`pageSize` max `100`).
- `src/features/menu/service.ts` — Server-only Prisma business logic (`listAdminCategories`, `getAdminCategoryById`, `createCategory`, `updateCategory`, `deleteCategory`, `listAdminProducts`, `getAdminProductById`, `createProduct`, `updateProduct`, `deleteProduct`, `getPublicMenu`).

Route Handlers in `src/app/api/` remain thin transport wrappers calling `assertSameOrigin`, `requireRequestRole(request, ROLE_POLICIES.MENU_MANAGEMENT)`, `parseWithSchema`, and `handleApiError`.

---

## 2. Database Models & Migration

- **Existing Models Reused:** `Category`, `Product`, and `OrderItem` (with `OrderItem.product` `ON DELETE RESTRICT` and price/name snapshot fields).
- **Minimal Additive Migration (`20261202174147_add_product_active_and_sort_order`):**
  - Added `isActive Boolean @default(true)` and `sortOrder Int @default(0)` to `Product`, plus `@@index([categoryId, isActive, sortOrder])`.
  - Distinguishes menu catalog visibility (`isActive`) from daily stock availability (`isAvailable`) and supports configured display ordering on `GET /api/menu`.

---

## 3. API Endpoints

### Public Menu (No Auth)
- `GET /api/menu` — Returns active categories (`isActive: true`) and active products (`isActive: true`) ordered by `sortOrder` and `name`, including `isAvailable` so sold-out items are clearly communicated without exposing internal admin fields.

### Admin Categories (`ADMIN` only — `MENU_MANAGEMENT`)
- `GET /api/admin/categories` — Search by name, filter by `isActive`, paginate (`page`, `pageSize`).
- `POST /api/admin/categories` — Create category (case-insensitive duplicate check -> `409`).
- `GET /api/admin/categories/[id]` — Get category by ID (`404` if missing).
- `PATCH /api/admin/categories/[id]` — Update category inside `$transaction`.
- `DELETE /api/admin/categories/[id]` — Delete category (`409` if products still belong to it).

### Admin Products (`ADMIN` only — `MENU_MANAGEMENT`)
- `GET /api/admin/products` — Search by name, filter by `categoryId`, `isAvailable`, `isActive`, paginate.
- `POST /api/admin/products` — Create product after verifying target category exists (`404` if missing).
- `GET /api/admin/products/[id]` — Get product by ID (`404` if missing).
- `PATCH /api/admin/products/[id]` — Update product (including `isAvailable` and `isActive` independently).
- `DELETE /api/admin/products/[id]` — Delete product (`409` if referenced by historical `OrderItem` records).

---

## 4. Swagger / OpenAPI Updates

Updated `src/lib/openapi/spec.ts` with `Public Menu`, `Admin Categories`, and `Admin Products` tags, request/response schemas, query parameters, `400`/`401`/`403`/`404`/`409` responses, and `staffSessionCookie` security on all admin endpoints.

---

## 5. Tests Executed & Results

- `npm run test:menu` (`tests/menu.test.ts`): **4/4** passed (public menu ordering/filtering/availability/empty state, category CRUD + duplicate + product-dependency delete block, product CRUD + price/category validation + `OrderItem` historical delete block, and `ADMIN`-only RBAC + role-spoofing + CSRF rejection).

---

## 6. Remaining Limitations

- **Product Image Storage (Cloudflare R2):** R2 upload integration is not implemented yet. `Product.imageUrl` accepts validated URLs (`nullable`) so future R2 integration plugs in cleanly without schema changes.
- **Frontend UI:** Admin menu management pages and customer QR menu UI are deferred to subsequent phases.
