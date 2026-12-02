# Phase 2.3 — Role-Based Authorization and Protected Backend Routes

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-01  
**Status:** Complete (Reusable RBAC policy & Route Handler guards implemented and verified)

---

## 1. Authorization Architecture

Authorization builds directly on the Phase 2.1/2.2 database-backed session foundation in `src/features/auth/`:

- `src/features/auth/permissions.ts` — Declarative `ROLE_POLICIES` matrix mapping operational domains to permitted `UserRole` arrays.
- `src/features/auth/auth.ts` — Server-only authentication & authorization helpers:
  - `getCurrentUser(prisma?, rawTokenOverride?)`
  - `requireAuth(prisma?, rawTokenOverride?)`
  - `hasRole(user, allowedRoles)`
  - `requireRole(allowedRoles, prisma?, rawTokenOverride?)`
  - `requireRequestAuth(request, prisma?)`
  - `requireRequestRole(request, allowedRoles, prisma?)`
  - `assertRole(user, allowedRoles)`

All roles are loaded from PostgreSQL (`staff_sessions -> users`) on every request. Client-supplied headers, query parameters, or request body role fields are ignored.

---

## 2. Role Permission Matrix

| Policy Key (`ROLE_POLICIES`) | `ADMIN` | `STAFF` | `KITCHEN` | Scope |
|---|---|---|---|---|
| `ALL_STAFF` | Yes | Yes | Yes | Authenticated staff profile (`/api/auth/me`) |
| `TABLES_AND_SESSIONS` | Yes | Yes | No | View & manage tables and table sessions |
| `ORDERS_VIEW` | Yes | Yes | Yes | View orders |
| `KITCHEN_OPERATIONS` | Yes | No | Yes | View kitchen queue & update kitchen order statuses |
| `PAYMENTS_AND_CLOSING` | Yes | Yes | No | Record offline payments & close table sessions |
| `MENU_MANAGEMENT` | Yes | No | No | Manage categories and products |
| `STAFF_MANAGEMENT` | Yes | No | No | Manage staff accounts |
| `REPORTS_VIEW` | Yes | No | No | View café reports |
| `SYSTEM_ADMIN` | Yes | No | No | System-wide administration |

---

## 3. Recommended Route Handler Protection Pattern

```ts
import type { NextRequest } from "next/server";
import { handleApiError, jsonSuccess } from "@/lib/utils/api-response";
import { requireRequestRole } from "@/features/auth/auth";
import { assertSameOrigin } from "@/features/auth/csrf";
import { ROLE_POLICIES } from "@/features/auth/permissions";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request); // Required for state-changing cookie-authenticated routes
    const staffUser = await requireRequestRole(
      request,
      ROLE_POLICIES.KITCHEN_OPERATIONS,
    );
    return jsonSuccess({ actorId: staffUser.id }, 200);
  } catch (error) {
    return handleApiError(error);
  }
}
```

---

## 4. Protected Endpoints

| Endpoint | Auth / Role Policy | Notes |
|---|---|---|
| `POST /api/auth/login` | Public (same-origin CSRF + Argon2id credentials) | Issues `lc_staff_session` cookie |
| `POST /api/auth/logout` | Same-origin CSRF + optional cookie | Revokes session & clears cookie |
| `GET /api/auth/me` | `requireRequestAuth(request)` (`ADMIN`, `STAFF`, `KITCHEN`) | Returns `401` if unauthenticated/expired/revoked/inactive; `Cache-Control: no-store` |
| `GET /api/openapi.json` | Dev-only (`404` in production) | Exposes no secrets or user data |

No unimplemented business endpoints were invented in Phase 2.3.

---

## 5. Authentication vs. Authorization & HTTP 401 vs. 403

- **Authentication (`401 UNAUTHORIZED`):** *"Who are you?"* — Returned when the `lc_staff_session` cookie is missing, unknown, expired, revoked, or belongs to an inactive user (`isActive = false`).
- **Authorization (`403 FORBIDDEN`):** *"Are you allowed to do this?"* — Returned when the user has a valid active session, but their database-backed `UserRole` is not included in the endpoint's permitted roles.

---

## 6. Security Considerations

- `server-only` guards prevent importing auth/RBAC helpers into Client Components.
- `requireRequestAuth` / `requireRequestRole` read only the `HttpOnly` `lc_staff_session` cookie and look up `User.role` in PostgreSQL.
- Inactive users (`isActive = false`) are rejected with `401` even if they hold an unexpired session token.
- State-changing authenticated endpoints must combine `requireRequestRole()` with `assertSameOrigin(request)`.

---

## 7. Automated Test Results

Executed:
- `npm run test:auth` (`tests/auth.test.ts`) — **6/6** passed
- `npm run test:auth-api` (`tests/auth-api.test.ts`) — **5/5** passed
- `npm run test:rbac` (`tests/authorization.test.ts`) — **3/3** passed (covering missing/expired/revoked/inactive `401`s on `/api/auth/me`, resistance to `x-user-role` / `?role=ADMIN` spoofing, and full `ADMIN`/`STAFF`/`KITCHEN` allow/deny matrix on Route Handlers)

---

## 8. Known Limitations

- Business endpoints for menu, tables, table sessions, orders, kitchen, and payments do not exist yet and will apply `ROLE_POLICIES` + `requireRequestRole()` as they are built in subsequent phases.
- Login brute-force rate limiting and Cloudflare Workers `argon2` native-addon verification remain deferred as documented in Phases 2.1 and 2.2.
