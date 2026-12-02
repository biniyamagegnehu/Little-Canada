# Phase 2.6 — Protected Staff Layouts and Role-Based Navigation

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-02  
**Status:** Complete (Protected staff layouts, server-side route guards, role-based navigation, and post-login redirects implemented and verified)

---

## 1. Route Structure

```text
src/app/
├── (auth)/
│   └── login/
│       └── page.tsx          # /login (redirects authenticated staff to role home)
└── (staff)/
    ├── admin/
    │   ├── layout.tsx        # ProtectedRoleLayout (ROLE_POLICIES.SYSTEM_ADMIN -> ADMIN)
    │   └── page.tsx          # /admin landing page
    ├── staff/
    │   ├── layout.tsx        # ProtectedRoleLayout (ROLE_POLICIES.TABLES_AND_SESSIONS -> ADMIN, STAFF)
    │   └── page.tsx          # /staff landing page
    └── kitchen/
        ├── layout.tsx        # ProtectedRoleLayout (ROLE_POLICIES.KITCHEN_OPERATIONS -> ADMIN, KITCHEN)
        └── page.tsx          # /kitchen landing page
```

---

## 2. Role-to-Destination Mapping

Centralized in `src/features/auth/navigation.ts` (`ROLE_HOME_ROUTES` / `getRoleHomeRoute`):

- `ADMIN` → `/admin`
- `STAFF` → `/staff`
- `KITCHEN` → `/kitchen`

All role lookups use the authenticated user returned by the backend (`/api/auth/me` or `getCurrentUser()`), never a browser-supplied role.

---

## 3. Server-Side Route Protection Strategy

1. `src/features/auth/route-access.ts` (`resolveProtectedRouteAccess`, `resolveLoginRedirect`) validates the `HttpOnly` `lc_staff_session` cookie against PostgreSQL via `getCurrentUser()`.
2. `src/features/auth/route-guard.ts` (`requirePageRole`, `redirectIfAuthenticated`) calls Next.js `redirect("/login")` when unauthenticated, expired, revoked, or inactive.
3. `src/components/shared/protected-role-layout.tsx` wraps `ProtectedRoleGate` in `<Suspense>` (compatible with Next.js 16 `cacheComponents: true`). If `status === "forbidden"`, it renders `AccessDeniedCard` (`403`) with a link back to the user's own workspace — protected children are never rendered.
4. No session tokens or secrets are passed to Client Components (`toSafeStaffUser` strips internal fields).

---

## 4. Navigation Permissions

Configured in `src/features/auth/navigation.ts` (`getNavItemsForRole`):

- **`ADMIN`:** Overview (`/admin`), Menu Management, Tables, Table Sessions, Payments, Reports, Staff Management (plus quick links to `/staff` and `/kitchen` on the Admin Overview page).
- **`STAFF`:** Overview (`/staff`), Tables, Table Sessions, Payments.
- **`KITCHEN`:** Kitchen Orders (`/kitchen`).

Future Phase 3+ destinations are rendered as accessible disabled navigation items (`aria-disabled="true"` with `"Soon"` badge) so no fake data or broken routes exist.

---

## 5. Login & Logout Redirect Behavior

- **Post-Login:** `StaffLoginForm` authenticates via `POST /api/auth/login`, verifies the session via `GET /api/auth/me`, and navigates via `router.replace(getRoleHomeRoute(result.user.role))` + `router.refresh()`.
- **Already Authenticated on `/login`:** `LoginAuthGate` calls `redirectIfAuthenticated()` on the server and redirects immediately to the user's role home route.
- **Logout:** Clicking **Sign out** in `StaffShell` calls `POST /api/auth/logout` (revoking the DB session and clearing `lc_staff_session`) and navigates to `/login` (`router.replace("/login"); router.refresh()`).

---

## 6. Tests Executed & Results

- `npm run test:auth` (`tests/auth.test.ts`): **6/6** passed
- `npm run test:auth-api` (`tests/auth-api.test.ts`): **5/5** passed
- `npm run test:rbac` (`tests/authorization.test.ts`): **3/3** passed
- `npm run test:security` (`tests/security-integration.test.ts`): **4/4** passed
- `npm run test:login-ui` (`tests/login-ui.test.ts`): **5/5** passed
- `npm run test:nav` (`tests/staff-navigation.test.ts`): **5/5** passed
- `npx tsc --noEmit`, `npm run lint`, and `npm run build`: all passed (`0` errors).

---

## 7. Known Limitations

- Business sub-routes (Menu, Tables, Sessions, Payments, Reports, Staff Management, Kitchen Orders queue) are intentionally disabled placeholders until Phase 3+.
- Live interactive browser click-through was not executed in Chrome DevTools because Chrome remote debugging is not enabled in this environment.
