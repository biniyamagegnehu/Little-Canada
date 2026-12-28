# Little Canada — Table & QR Code Permission Hardening Report

## 1. Original Permission Problem
In `docs/role-permission-audit.md`, `POST /api/admin/tables`, `PATCH /api/admin/tables/[id]`, and `DELETE /api/admin/tables/[id]` were all protected by `ROLE_POLICIES.TABLES_AND_SESSIONS` (`["ADMIN", "STAFF"]`). As a result:
- `STAFF` could create, edit, deactivate/activate, and delete restaurant tables via direct API calls and via the `TableManager` UI.
- Only `ADMIN` should be permitted to perform administrative table and QR configuration mutations, while `STAFF` should retain read-only operational table/QR access and full table-session, billing, payment, and closure permissions.

---

## 2. Files Inspected
- `prisma/schema.prisma`
- `src/features/auth/permissions.ts`
- `src/app/api/admin/tables/route.ts`
- `src/app/api/admin/tables/[id]/route.ts`
- `src/app/(staff)/admin/tables/page.tsx`
- `src/app/(staff)/admin/tables/layout.tsx`
- `src/app/(staff)/admin/table-sessions/layout.tsx`
- `src/features/tables/components/table-manager.tsx`
- `src/features/tables/components/table-qr-dialog.tsx`
- `tests/tables.test.ts`
- `tests/tables-ui.test.ts`
- `tests/staff-navigation.test.ts`

*(No Prisma schema changes or migrations were required; the existing `UserRole` enum and `StaffSession` model fully support this hardening.)*

---

## 3. Files Changed
- `src/features/auth/permissions.ts` — Added `TABLES_MANAGEMENT: ["ADMIN"]`.
- `src/app/api/admin/tables/route.ts` — Restricted `POST` to `ROLE_POLICIES.TABLES_MANAGEMENT` (`GET` remains `TABLES_AND_SESSIONS`).
- `src/app/api/admin/tables/[id]/route.ts` — Restricted `PATCH` and `DELETE` to `ROLE_POLICIES.TABLES_MANAGEMENT` (`GET` remains `TABLES_AND_SESSIONS`).
- `src/app/(staff)/admin/tables/page.tsx` — Loads the authenticated user server-side and passes `canManageTables={user?.role === "ADMIN"}` to `<TableManager />`.
- `src/features/tables/components/table-manager.tsx` — Added `canManageTables` prop gating all create, edit, activate/deactivate, and delete UI controls while preserving read-only table browsing and **View QR**.
- `tests/tables.test.ts` — Updated table-creation/editing calls in the QR-preservation test to use `adminToken`, and expanded RBAC assertions to verify `STAFF` gets `200` on reads and `403` on all mutations (`POST`, `PATCH` edit, `PATCH` deactivate, `DELETE`) and `KITCHEN` gets `403` on all endpoints.
- `tests/tables-ui.test.ts` — Verified `ROLE_POLICIES.TABLES_MANAGEMENT` equals `["ADMIN"]` and that `admin/tables/page.tsx` passes `canManageTables={user?.role === "ADMIN"}`.

---

## 4. Backend Authorization Changes
| Endpoint | Method | Before | After | `ADMIN` | `STAFF` | `KITCHEN` | Unauth |
|---|---|---|---|:-:|:-:|:-:|:-:|
| `/api/admin/tables` | `GET` | `TABLES_AND_SESSIONS` | `TABLES_AND_SESSIONS` | `200` | `200` | `403` | `401` |
| `/api/admin/tables` | `POST` | `TABLES_AND_SESSIONS` | **`TABLES_MANAGEMENT`** | `201` | **`403`** | `403` | `401` |
| `/api/admin/tables/[id]` | `GET` | `TABLES_AND_SESSIONS` | `TABLES_AND_SESSIONS` | `200` | `200` | `403` | `401` |
| `/api/admin/tables/[id]` | `PATCH` | `TABLES_AND_SESSIONS` | **`TABLES_MANAGEMENT`** | `200` | **`403`** | `403` | `401` |
| `/api/admin/tables/[id]` | `DELETE` | `TABLES_AND_SESSIONS` | **`TABLES_MANAGEMENT`** | `200` / `409` | **`403`** | `403` | `401` |
| `/api/admin/table-sessions` | `GET`, `POST` | `TABLES_AND_SESSIONS` | Unchanged | `200` / `201` | `200` / `201` | `403` | `401` |
| `/api/admin/table-sessions/[id]` | `GET` | `TABLES_AND_SESSIONS` | Unchanged | `200` | `200` | `403` | `401` |
| `/api/admin/table-sessions/[id]/payments` | `GET`, `POST` | `PAYMENTS_AND_CLOSING` | Unchanged | `200` / `201` | `200` / `201` | `403` | `401` |
| `/api/admin/table-sessions/[id]/close` | `POST` | `PAYMENTS_AND_CLOSING` | Unchanged | `200` | `200` | `403` | `401` |

*(No separate QR generation or regeneration mutation endpoint exists; permanent QR tokens are created automatically when `ADMIN` creates a table and remain immutable across edits and status toggles.)*

---

## 5. Frontend Visibility Changes
- **ADMIN (`canManageTables={true}`):** Retains full **Add Table**, **Create / Edit Table Form**, **View QR**, **Edit**, **Activate / Deactivate**, **Delete**, and confirmation dialog.
- **STAFF (`canManageTables={false}`):**
  - Hidden: **Add Table**, **Create / Edit Table Form**, **Edit**, **Activate / Deactivate**, **Delete**, and `ConfirmDeleteDialog`.
  - Preserved: Full-width read-only table list, search, status filter, session count, and **View QR** (view/copy/download permanent QR PNG).
  - Header description updated to read-only wording for `STAFF`.
- **KITCHEN & CUSTOMER:** Unchanged.

---

## 6. Requirement Classification
| Requirement | Status | Notes |
|---|---|---|
| `ADMIN` full table & QR management | **IMPLEMENTED** | Verified via `TABLES_MANAGEMENT` policy and `tests/tables.test.ts`. |
| `STAFF` blocked from create/edit/deactivate/delete table APIs | **IMPLEMENTED** | Returns standardized `403 Forbidden` on `POST`, `PATCH`, `DELETE`. |
| `STAFF` blocked from generating/regenerating QR codes | **IMPLEMENTED** | QR tokens are created only on `ADMIN`-only `POST /api/admin/tables` and are immutable on edit. |
| `STAFF` read-only operational table & QR viewing | **IMPLEMENTED** | `GET /api/admin/tables` and `/[id]` remain allowed; **View QR** preserved in UI. |
| `STAFF` retains table session, payment, and close permissions | **IMPLEMENTED** | Verified by `test:sessions` (3/3) and `test:payments` (4/4). |
| `KITCHEN` permissions unchanged | **IMPLEMENTED** | `403` on all table endpoints (even with spoofed `x-user-role: ADMIN`). |
| `CUSTOMER` QR ordering & tracking unchanged | **IMPLEMENTED** | Verified by public QR verification tests in `test:tables`. |
| `TableManager` UI hides mutation controls for `STAFF` | **IMPLEMENTED** | Driven server-side from `getCurrentUser()?.role === "ADMIN"`. |

---

## 7. Test Execution Results
| Check | Result |
|---|---|
| `npx tsc --noEmit` | **Passed** (`exit 0`) |
| `npm run lint` | **Passed** (`exit 0`) |
| `npm run test:tables-ui` | **Passed** (`5/5`) |
| `npm run test:tables` (live PostgreSQL) | **Passed** (`4/4`) |
| `npm run test:sessions` (live PostgreSQL) | **Passed** (`3/3`) |
| `npm run test:payments` (live PostgreSQL) | **Passed** (`4/4`) |
| `npm run test:nav` (live PostgreSQL) | **4/5 passed** — 1 unrelated stale assertion in `tests/staff-navigation.test.ts:249` checking `aria-label="Mobile bottom navigation"` instead of `ariaLabel="Mobile bottom navigation"` |

---

## 8. Confirmation of STAFF Session-Management Permissions
Both `tests/table-sessions.test.ts` (**3/3**) and `tests/payments.test.ts` (**4/4**) passed against live PostgreSQL with zero changes to `TABLES_AND_SESSIONS` or `PAYMENTS_AND_CLOSING` policies on session, billing, payment, and close endpoints.

---

## 9. Remaining Security Concerns (Out of Scope for This Task)
1. **Shared `/admin/tables` and `/admin/table-sessions` URL prefix:** `STAFF` still navigates under `/admin/` for operational views.
2. **Stale test assertion:** `tests/staff-navigation.test.ts:249` expects `aria-label="Mobile bottom navigation"` instead of `ariaLabel="Mobile bottom navigation"`.
3. **Staff account management & business settings:** Remain unimplemented (documented in `docs/role-permission-audit.md`).
4. **OpenAPI spec exposure (`/api/openapi.json`):** Confirm whether unauthenticated exposure should be disabled or restricted in production.
