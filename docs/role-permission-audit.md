# Little Canada — Role-Based Architecture & Permission Audit

**Audit Type:** Read-Only  
**Scope:** Database schema, authentication & session handling, API route authorization, frontend layouts/routes, navigation, and customer session isolation.  
**Status:** No source code, database schemas, migrations, or authentication logic were modified.

---

## 1. Role Definitions

### Database-Backed Roles (`prisma/schema.prisma`)
```prisma
enum UserRole {
  ADMIN
  STAFF
  KITCHEN
}
```
- **Model:** `User` (`users` table) with `id`, `name`, `email` (unique), `passwordHash` (Argon2), `role` (`UserRole`, default `STAFF`), `isActive` (`Boolean`, default `true`), `createdAt`, `updatedAt`.
- **Sessions:** `StaffSession` (`staff_sessions` table) stores `tokenHash` (unique), `expiresAt`, `revokedAt`, and cascades on `User` deletion.
- **Customer Role:** There is **no** `CUSTOMER` database role or login account. Customers interact anonymously via:
  - Table QR codes (`RestaurantTable.qrToken` → `/t/[qrToken]`).
  - Per-order cryptographic tracking tokens (`Order.trackingTokenHash` → `/track/[token]`).

### Authorization Policies (`src/features/auth/permissions.ts`)
| Policy Key | Permitted Roles | Current Usage |
|---|---|---|
| `ALL_STAFF` | `ADMIN`, `STAFF`, `KITCHEN` | Defined; not referenced directly by routes |
| `TABLES_AND_SESSIONS` | `ADMIN`, `STAFF` | Tables & QR CRUD, table-session list/open/detail, `/staff/*`, `/admin/tables`, `/admin/table-sessions` |
| `ORDERS_VIEW` | `ADMIN`, `STAFF`, `KITCHEN` | `GET /api/kitchen/orders` |
| `KITCHEN_OPERATIONS` | `ADMIN`, `KITCHEN` | `PATCH /api/kitchen/orders/[id]/status`, `/kitchen/*` |
| `PAYMENTS_AND_CLOSING` | `ADMIN`, `STAFF` | `GET/POST /api/admin/table-sessions/[id]/payments`, `POST /api/admin/table-sessions/[id]/close` |
| `MENU_MANAGEMENT` | `ADMIN` | Categories CRUD, products CRUD, product image upload |
| `STAFF_MANAGEMENT` | `ADMIN` | **Defined, unused** (no API or UI exists) |
| `REPORTS_VIEW` | `ADMIN` | `GET /api/admin/reports` |
| `SYSTEM_ADMIN` | `ADMIN` | `/admin/(admin-only)/*` layout (dashboard, menu, reports) |

### Authentication & Session Enforcement
- **Login:** Single shared `/login` page (`src/app/(auth)/login/page.tsx`) backed by `POST /api/auth/login` (`authenticateStaffCredentials` + `createStaffSession`).
- **Session validation:** `getCurrentUser()` (`src/features/auth/auth.ts`) reads the session cookie, hashes it, queries `StaffSession` + `User` in PostgreSQL, checks expiration, revocation, and `isActive`.
- **Route guards:** `ProtectedRoleLayout` → `requirePageRole(allowedRoles)` → `resolveProtectedRouteAccess(...)`. Unauthenticated/expired/revoked/inactive requests redirect to `/login`; unauthorized roles receive a 403 `AccessDeniedCard`.
- **API guards:** `requireRequestRole(request, policy)` validates session + role on every protected endpoint; state-changing customer and staff endpoints enforce CSRF origin checks (`assertSameOrigin`).
- **Post-login redirects (`src/features/auth/navigation.ts`):**
  - `ADMIN` → `/admin/dashboard`
  - `STAFF` → `/staff/dashboard`
  - `KITCHEN` → `/kitchen/dashboard`

---

## 2. Detailed Permission Matrix

Classification legend:
- **IMPLEMENTED** — Verified in backend API, authorization, and UI.
- **PARTIALLY IMPLEMENTED** — Some functionality exists, but incomplete or missing UI/API.
- **NOT IMPLEMENTED** — No implementation found.
- **NEEDS VERIFICATION** — Cannot establish full correctness from inspected code alone.

### ADMIN
| Responsibility | Status | Evidence / Notes |
|---|---|---|
| Dashboard and business overview | **IMPLEMENTED** | `/admin/dashboard` renders `AdminDashboardOverview` backed by `/api/admin/reports`, `/api/admin/table-sessions`, and `/api/kitchen/orders`. |
| Menu and product management | **IMPLEMENTED** | `/admin/menu`, `/admin/menu/categories`, `/admin/menu/products` backed by `/api/admin/categories/*`, `/api/admin/products/*`, and `/api/admin/uploads/product-image` (`MENU_MANAGEMENT`). |
| Tables and QR codes | **IMPLEMENTED** | `/admin/tables` backed by `/api/admin/tables/*`. *(Note: also writable by `STAFF` — see Section 6.)* |
| Staff accounts and roles | **NOT IMPLEMENTED** | `ROLE_POLICIES.STAFF_MANAGEMENT` exists, but there is no `/api/admin/users` API or `/admin/staff` UI. Accounts can only be created via CLI (`scripts/create-admin.ts`) or direct DB access. |
| Reports | **IMPLEMENTED** | `/admin/reports` backed by `GET /api/admin/reports` (`REPORTS_VIEW`). |
| Business settings | **NOT IMPLEMENTED** | Business details (address, hours, phone, TikTok, hero video) are hardcoded in `src/lib/config/public-business.ts`; no settings API or UI exists. |
| Payment and session oversight | **IMPLEMENTED** | Full access to `/admin/table-sessions`, payments API, and session closure (`PAYMENTS_AND_CLOSING` + `TABLES_AND_SESSIONS`). |

### KITCHEN
| Responsibility | Status | Evidence / Notes |
|---|---|---|
| View incoming orders | **IMPLEMENTED** | `/kitchen/dashboard` calls `GET /api/kitchen/orders` (`ORDERS_VIEW`). |
| Accept and prepare orders | **IMPLEMENTED** | Status updates via `PATCH /api/kitchen/orders/[id]/status` (`KITCHEN_OPERATIONS`). |
| Update preparation status | **IMPLEMENTED** | Transition controls inside `KitchenDashboard`, enforced server-side. |
| Mark orders as ready | **IMPLEMENTED** | Supported via `OrderStatus.READY` and kitchen status API. |
| View relevant order details | **IMPLEMENTED** | Order number, table number, items, quantities, notes, and timestamps are displayed in KDS cards. |

### STAFF
| Responsibility | Status | Evidence / Notes |
|---|---|---|
| Manage table sessions | **IMPLEMENTED** | `/staff/dashboard` and `/admin/table-sessions` backed by `/api/admin/table-sessions/*` (`TABLES_AND_SESSIONS`). |
| Monitor incoming orders | **PARTIALLY IMPLEMENTED** | Backend allows `STAFF` on `GET /api/kitchen/orders` (`ORDERS_VIEW`), **but** `STAFF` has no Orders page or nav item and is blocked from `/kitchen/dashboard` (`KITCHEN_OPERATIONS`). |
| View order history | **PARTIALLY IMPLEMENTED** | `STAFF` can view orders scoped inside a specific table session on `/admin/table-sessions`, and has API read access to `GET /api/kitchen/orders`, **but** has no dedicated order-history screen. |
| Prepare and process bills | **IMPLEMENTED** | Billing/totals computed and displayed within table session detail view. |
| Record payments | **IMPLEMENTED** | `GET/POST /api/admin/table-sessions/[id]/payments` (`PAYMENTS_AND_CLOSING`). |
| Close completed sessions | **IMPLEMENTED** | `POST /api/admin/table-sessions/[id]/close` (`PAYMENTS_AND_CLOSING`). |

### CUSTOMER
| Responsibility | Status | Evidence / Notes |
|---|---|---|
| Browse menu | **IMPLEMENTED** | Public `/menu` and QR ordering `/t/[qrToken]` backed by `GET /api/menu`. |
| Add products to cart | **IMPLEMENTED** | Client-side cart state inside `CustomerOrderExperience` (`/t/[qrToken]`). |
| Submit orders | **IMPLEMENTED** | `POST /api/orders` with `assertSameOrigin` CSRF check and required `Idempotency-Key` header. |
| Track order status | **IMPLEMENTED** | Public `/track/[token]` backed by `GET /api/orders/track/[token]` using hashed `Order.trackingTokenHash`. |
| View their ordering session | **PARTIALLY IMPLEMENTED** | Customers can track **individual orders** via `/track/[token]` and view confirmation immediately after submit, **but** there is no endpoint/UI for a customer to view all orders across their entire `TableSession` or a running session bill. |

---

## 3. Existing Routes and Interfaces by Role

| Route | Layout Guard | `LOGGED OUT` | `KITCHEN` | `STAFF` | `ADMIN` |
|---|---|:---:|:---:|:---:|:---:|
| `/`, `/menu`, `/about`, `/gallery`, `/contact` | Public layout | Allow | Allow | Allow | Allow |
| `/t/[qrToken]` | Public QR ordering | Allow | Allow | Allow | Allow |
| `/track/[token]` | Public order tracking | Allow | Allow | Allow | Allow |
| `/login` | Shared login (`redirectIfAuthenticated`) | Allow | → `/kitchen/dashboard` | → `/staff/dashboard` | → `/admin/dashboard` |
| `/admin/dashboard` | `SYSTEM_ADMIN` (`ADMIN`) | → `/login` | 403 | 403 | Allow |
| `/admin/menu/**` | `SYSTEM_ADMIN` (`ADMIN`) | → `/login` | 403 | 403 | Allow |
| `/admin/reports` | `SYSTEM_ADMIN` (`ADMIN`) | → `/login` | 403 | 403 | Allow |
| `/admin/tables` | `TABLES_AND_SESSIONS` (`ADMIN`, `STAFF`) | → `/login` | 403 | Allow | Allow |
| `/admin/table-sessions` | `TABLES_AND_SESSIONS` (`ADMIN`, `STAFF`) | → `/login` | 403 | Allow | Allow |
| `/staff/dashboard` | `TABLES_AND_SESSIONS` (`ADMIN`, `STAFF`) | → `/login` | 403 | Allow | Allow |
| `/kitchen/dashboard` | `KITCHEN_OPERATIONS` (`ADMIN`, `KITCHEN`) | → `/login` | Allow | 403 | Allow |
| `/admin`, `/staff`, `/kitchen`, `/kitchen/orders` | Redirect pages | → `/login` | → canonical | → canonical | → canonical |

**Navigation summary (`src/features/auth/navigation.ts` + `src/components/shared/staff-shell.tsx`):**
- **ADMIN:** Overview (`/admin/dashboard`), Menu Management (`/admin/menu`), Tables (`/admin/tables`), Table Sessions (`/admin/table-sessions`), Kitchen (`/kitchen/dashboard`), Reports (`/admin/reports`). Mobile bottom nav: Overview, Menu, Sessions, Reports, More (Tables & QR, Kitchen, Sign out).
- **STAFF:** Overview (`/staff/dashboard`), Tables (`/admin/tables`), Table Sessions (`/admin/table-sessions`). Mobile bottom nav: Overview, Tables, Sessions.
- **KITCHEN:** Kitchen Orders (`/kitchen/dashboard`). Mobile bottom bar: Active, Preparing, Ready, History quick filters.

---

## 4. Existing API Authorization

| Endpoint | Methods | Guard / Policy | Allowed Roles |
|---|---|---|---|
| `/api/auth/login` | `POST` | Public (credentials verified via Argon2) | Anyone |
| `/api/auth/logout` | `POST` | Revokes session cookie if present | Anyone |
| `/api/auth/me` | `GET` | Session cookie required | Authenticated staff |
| `/api/menu` | `GET` | Public | Anyone |
| `/api/tables/verify` | `POST` / `GET` | Public QR verification | Anyone |
| `/api/orders` | `POST` | Public + `assertSameOrigin` + `Idempotency-Key` | Anyone with valid open table QR |
| `/api/orders/track/[token]` | `GET` | Public token-hash lookup (`trackingTokenHash`) | Anyone holding valid token |
| `/api/admin/categories` & `/[id]` | `GET`, `POST`, `PATCH`, `DELETE` | `MENU_MANAGEMENT` | `ADMIN` |
| `/api/admin/products` & `/[id]` | `GET`, `POST`, `PATCH`, `DELETE` | `MENU_MANAGEMENT` | `ADMIN` |
| `/api/admin/uploads/product-image` | `POST` | `MENU_MANAGEMENT` | `ADMIN` |
| `/api/admin/reports` | `GET` | `REPORTS_VIEW` | `ADMIN` |
| `/api/admin/tables` & `/[id]` | `GET`, `POST`, `PATCH`, `DELETE` | `TABLES_AND_SESSIONS` | `ADMIN`, `STAFF` |
| `/api/admin/table-sessions` | `GET`, `POST` | `TABLES_AND_SESSIONS` | `ADMIN`, `STAFF` |
| `/api/admin/table-sessions/[id]` | `GET` | `TABLES_AND_SESSIONS` | `ADMIN`, `STAFF` |
| `/api/admin/table-sessions/[id]/payments` | `GET`, `POST` | `PAYMENTS_AND_CLOSING` | `ADMIN`, `STAFF` |
| `/api/admin/table-sessions/[id]/close` | `POST` | `PAYMENTS_AND_CLOSING` | `ADMIN`, `STAFF` |
| `/api/kitchen/orders` | `GET` | `ORDERS_VIEW` | `ADMIN`, `STAFF`, `KITCHEN` |
| `/api/kitchen/orders/[id]/status` | `PATCH` | `KITCHEN_OPERATIONS` | `ADMIN`, `KITCHEN` |
| `/api/openapi.json` | `GET` | **NEEDS VERIFICATION** (check whether public exposure is intended in production) | Unauthenticated |

---

## 5. Missing Functionality

1. **Staff Account & Role Management (ADMIN):** No API routes (`/api/admin/users`) or UI (`/admin/staff`) to create, edit, deactivate, change roles, or reset passwords for staff accounts.
2. **Business Settings Management (ADMIN):** No DB model, API, or UI to edit café address, opening hours, phone, TikTok, or hero media configuration — currently static in `src/lib/config/public-business.ts`.
3. **Staff Incoming Orders & Order History UI (STAFF):** Backend grants `STAFF` read access to `GET /api/kitchen/orders`, but there is no `/staff/orders` screen for front-of-house staff to monitor order readiness or browse past orders outside an individual session.
4. **Customer Ordering Session View (CUSTOMER):** Customers can only track individual orders via `/track/[token]`. There is no customer-facing view listing all orders placed within their active table session or their cumulative session bill.
5. **Audit Log Viewer (ADMIN):** The `AuditLog` model exists in Prisma, but there is no admin API or UI to review audit history.

---

## 6. Security Gaps & Overlapping Responsibilities

1. **Overly Broad Table Mutation Permission for `STAFF`:**
   - `POST /api/admin/tables`, `PATCH /api/admin/tables/[id]`, and `DELETE /api/admin/tables/[id]` use `ROLE_POLICIES.TABLES_AND_SESSIONS` (`["ADMIN", "STAFF"]`).
   - This allows `STAFF` accounts to **create, modify, deactivate, and delete** restaurant tables and QR codes. Consider splitting read-only table listing (`TABLES_VIEW`: `ADMIN`, `STAFF`) from table/QR mutations (`TABLES_MANAGEMENT`: `ADMIN` only).
2. **Shared `/admin/tables` and `/admin/table-sessions` URLs:**
   - `STAFF` navigates into `/admin/tables` and `/admin/table-sessions` even though they are under the `/admin/` URL prefix. While protected by `TABLES_AND_SESSIONS`, this blurs the boundary between admin-only and staff-operational workspaces.
3. **`ADMIN` Cross-Role Access Overlap:**
   - `ADMIN` is authorized for `SYSTEM_ADMIN`, `TABLES_AND_SESSIONS`, and `KITCHEN_OPERATIONS`, so `ADMIN` can enter `/staff/dashboard` and `/kitchen/dashboard` directly. This matches existing `ROLE_POLICIES`, but should be confirmed as the intended business rule.
4. **OpenAPI Spec Exposure (`/api/openapi.json`):**
   - **NEEDS VERIFICATION:** Confirm whether `/api/openapi.json` should be disabled or gated behind `SYSTEM_ADMIN` in production.
5. **Customer Order Isolation Assessment:**
   - Customer tracking uses hashed unguessable tokens (`Order.trackingTokenHash`) with no sequential ID enumeration exposed on `/api/orders/track/[token]`.
   - Customer ordering requires an active `OPEN` table session and valid `qrToken` + `Idempotency-Key` + `assertSameOrigin`.
   - **Gap:** Any person who physically knows or scans a table's static `qrToken` while a session is `OPEN` can submit new orders to that session (inherent to static QR table ordering; acceptable for dine-in if staff actively close completed sessions).

---

## 7. Recommended Implementation Sequence

1. **Split Table Read vs. Write Permissions (Security Hardening):**
   - Add `TABLES_VIEW` (`ADMIN`, `STAFF`) for listing/viewing QR codes and restrict table creation/update/deletion to `ADMIN` only (`TABLES_MANAGEMENT`).
2. **Staff Account & Role Management (ADMIN):**
   - Build `/api/admin/users` (list, create, update role/status, password reset, revoke sessions) guarded by `ROLE_POLICIES.STAFF_MANAGEMENT`, plus `/admin/staff` UI linked from Admin navigation.
3. **Staff Orders Monitor & History View (STAFF):**
   - Add a read-only `/staff/orders` screen reusing the existing `GET /api/kitchen/orders` (`ORDERS_VIEW`) endpoint so front-of-house staff can monitor `RECEIVED`/`PREPARING`/`READY` orders without accessing kitchen mutation controls.
4. **Customer Session Summary (Optional Enhancement):**
   - Add a scoped, signed/token-gated endpoint allowing customers to view their active session's orders and running subtotal if desired.
5. **Business Settings & Audit Log Viewer (ADMIN):**
   - Move `public-business.ts` fields to a DB-backed settings table with an `/admin/settings` UI and expose a read-only `/admin/audit-logs` view for `AuditLog` entries.
6. **Production Hardening Check:**
   - Decide whether `/api/openapi.json` should be gated behind `SYSTEM_ADMIN` or disabled in production environments.
