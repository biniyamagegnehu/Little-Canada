# UI/UX Stage 2 — Admin Layout and Dashboard Redesign

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-06  
**Status:** Complete (Grouped collapsible admin shell, live-data Admin Overview dashboard, Stage 2 tests, and build verified)

---

## 1. Existing Architecture Inspected

- **Route & Protection:** `src/app/(staff)/admin/(admin-only)/layout.tsx` wraps `/admin`, `/admin/menu`, and `/admin/reports` with `ProtectedRoleLayout` (`ROLE_POLICIES.SYSTEM_ADMIN` -> `ADMIN` only), while `/admin/tables` and `/admin/table-sessions` use `ROLE_POLICIES.TABLES_AND_SESSIONS` (`ADMIN`, `STAFF`).
- **Navigation & Shell:** `src/components/shared/staff-shell.tsx` and `src/features/auth/navigation.ts` previously rendered a flat navigation list without icons, collapsible desktop sidebar, or top breadcrumb header.
- **Previous Overview:** `src/app/(staff)/admin/(admin-only)/page.tsx` only displayed a static placeholder card with two workspace links.

---

## 2. New Admin Layout & Navigation Structure

- **Grouped Navigation (`src/features/auth/navigation.ts`):**
  - Added `StaffNavGroup` (`"Main" | "Business" | "Administration"`) and `groupStaffNavItems()` while preserving `getNavItemsForRole()` item order and permission boundaries:
    - **ADMIN:** `Main` (`Overview`, `Menu Management`, `Tables`, `Table Sessions`), `Business` (`Payments` [Soon], `Reports`), `Administration` (`Staff Management` [Soon]).
    - **STAFF:** `Main` (`Overview`, `Tables`, `Table Sessions`), `Business` (`Payments` [Soon]).
    - **KITCHEN:** `Main` (`Kitchen Orders`).
- **Upgraded `StaffShell` (`src/components/shared/staff-shell.tsx`):**
  - **Desktop:** Sticky collapsible left sidebar (`w-64` expanded / `w-20` collapsed) with inline SVG icons, tooltips when collapsed, `ThemeToggle` (`segmented` / `cycle`), staff profile card, and sign-out button, plus a sticky top header with breadcrumb (`section / title`), user name, and role badge.
  - **Tablet / Mobile:** Sticky top bar (`lg:hidden`) with `BrandWordmark`, `ThemeToggle`, role badge, and responsive `#mobile-staff-nav` drawer.
  - **Active Link Accuracy:** Exact match for root workspaces (`/admin`, `/staff`, `/kitchen`) and prefix match for sub-routes.

---

## 3. Dashboard Components & Real Data Sources

Implemented in `src/features/admin/components/admin-dashboard-overview.tsx` and `src/app/(staff)/admin/(admin-only)/page.tsx`:

- **Data Sources (no fake/mock data, zero backend changes):**
  - `fetchAdminReport({ preset: "daily" })` (`GET /api/admin/reports?preset=daily`) -> Today's revenue, `PAID` payment count, today's order counts, active/opened/closed session counts, and today's payment-method breakdown (`CASH`, `CARD`, `MOBILE_TRANSFER`, `OTHER`).
  - `fetchKitchenOrders({ status: "ACTIVE", sort: "desc", page: 1, limit: 5 })` (`GET /api/kitchen/orders`) -> Orders currently in kitchen count (`pagination.total`) and recent active orders list.
  - `fetchAdminTableSessions({ status: "OPEN", sortOrder: "desc", page: 1, pageSize: 5 })` (`GET /api/admin/table-sessions`) -> Active table sessions list with order counts and `PaymentStatusBadge`.
- **Quick Actions:** Direct links to `/admin/table-sessions`, `/admin/menu`, `/admin/tables`, `/admin/reports`, and `/kitchen`.
- **States:** Loading skeletons (`aria-busy="true"`), empty states (`EmptyState`), and error alerts (`role="alert"` + `Retry`).

---

## 4. Files Created & Modified

**Created:**
- `src/features/admin/components/admin-dashboard-overview.tsx`
- `tests/admin-dashboard-ui.test.ts`

**Modified:**
- `src/features/auth/navigation.ts`
- `src/components/shared/staff-shell.tsx`
- `src/components/shared/protected-role-layout.tsx`
- `src/app/(staff)/admin/(admin-only)/page.tsx`
- `package.json` (`"test:admin-ui"`)

---

## 5. Verification Results

- `npm run test:admin-ui`: **4/4** passed
- `npm run test:design-system`: **5/5** passed
- `npm run test:menu-ui`: **4/4** passed
- `npm run test:tables-ui`: **5/5** passed
- `npm run test:sessions-ui`: **7/7** passed
- `npm run test:payments-ui`: **6/6** passed
- `npm run test:reports-ui`: **5/5** passed
- `npm run test:nav`: **5/5** passed
- `npm run test:rbac`: **3/3** passed
- `npx tsc --noEmit`: passed (exit `0`)
- `npm run lint`: passed (`eslint`, `0` errors, `0` warnings)
- `npm run build`: passed (`next build`, `32/32` pages & routes built cleanly)

---

## 6. Remaining Issues / Notes

- **Unimplemented placeholder routes:** `Payments` (`/admin/payments`, `/staff/payments`) and `Staff Management` (`/admin/staff`) remain `isAvailable: false` (`Soon`) since dedicated standalone pages are not part of the current backend/scope (payments are managed inside `/admin/table-sessions`).
- **Live browser screenshots:** Responsive layout and light/dark theme switching were verified via SSR component tests and production build; interactive browser visual inspection is recommended before moving to Stage 3.
